const express = require("express");
const archiver = require("archiver");
const fs = require("fs");
const fsp = require("fs/promises");
const path = require("path");
const os = require("os");
const { pipeline } = require("stream/promises");
const { Transform } = require("stream");

const app = express();
const port = Number(process.env.PORT || 3000);
const storageRoot = getStorageRoot();
const listenHost = getListenHost();
const maxUploadBytes = getMaxUploadBytes();

const logsDir = path.join(__dirname, "logs");
const logFilePath = path.join(logsDir, "server.log");

app.use(express.static(path.join(__dirname, "public")));
app.use(requestLoggerMiddleware);

app.get("/api/config", (_req, res) => {
  res.json({
    storageRoot,
    listenHost,
    port,
    maxUploadBytes,
    urls: getAccessUrls(listenHost, port)
  });
});

app.get("/api/list", async (req, res) => {
  try {
    const relativePath = normalizeRelativePath(req.query.path || "");
    const absolutePath = resolveInsideStorage(relativePath);
    await ensureDirectory(absolutePath);

    const stat = await fsp.stat(absolutePath);
    if (!stat.isDirectory()) {
      return sendError(res, new Error("目标不是文件夹。"), 400);
    }

    const dirents = await fsp.readdir(absolutePath, { withFileTypes: true });
    const items = await Promise.all(
      dirents.map(async (dirent) => {
        const itemRelativePath = joinRelative(relativePath, dirent.name);
        const itemAbsolutePath = resolveInsideStorage(itemRelativePath);
        const itemStat = await fsp.stat(itemAbsolutePath);
        return {
          name: dirent.name,
          path: itemRelativePath,
          type: dirent.isDirectory() ? "directory" : "file",
          size: dirent.isDirectory() ? null : itemStat.size,
          mtime: itemStat.mtime
        };
      })
    );

    items.sort((a, b) => {
      if (a.type !== b.type) {
        return a.type === "directory" ? -1 : 1;
      }
      return a.name.localeCompare(b.name, "zh-Hans-CN");
    });

    res.json({
      currentPath: relativePath,
      items
    });
  } catch (error) {
    sendError(res, error);
  }
});

app.post("/api/upload-file", async (req, res) => {
  let tempFilePath = "";
  try {
    const baseRelativePath = normalizeRelativePath(req.query.path || "");
    const fileRelativePath = normalizeRelativePath(req.query.relative || "");
    if (!fileRelativePath) {
      return sendError(res, new Error("缺少 relative 文件路径参数。"), 400);
    }

    const contentLengthHeader = req.headers["content-length"];
    const contentLength = Number(contentLengthHeader || 0);
    if (contentLengthHeader && Number.isFinite(contentLength) && contentLength > maxUploadBytes) {
      return sendError(res, new Error(`文件过大，超过限制 ${formatBytes(maxUploadBytes)}。`), 413);
    }

    const targetRelative = joinRelative(baseRelativePath, fileRelativePath);
    const targetAbsolute = resolveInsideStorage(targetRelative);
    await ensureDirectory(path.dirname(targetAbsolute));

    const tempName = `${path.basename(targetAbsolute)}.uploading-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    tempFilePath = path.join(path.dirname(targetAbsolute), tempName);

    let writtenBytes = 0;
    const limiter = new Transform({
      transform(chunk, _encoding, callback) {
        writtenBytes += chunk.length;
        if (writtenBytes > maxUploadBytes) {
          const err = new Error(`文件过大，超过限制 ${formatBytes(maxUploadBytes)}。`);
          err.code = "UPLOAD_TOO_LARGE";
          callback(err);
          return;
        }
        callback(null, chunk);
      }
    });

    await pipeline(req, limiter, fs.createWriteStream(tempFilePath, { flags: "wx" }));

    if (writtenBytes <= 0) {
      await safeDelete(tempFilePath);
      tempFilePath = "";
      return sendError(res, new Error("没有收到文件内容。"), 400);
    }

    await fsp.rename(tempFilePath, targetAbsolute);
    tempFilePath = "";

    writeLog("INFO", "upload success", {
      path: targetRelative,
      bytes: writtenBytes
    });

    res.json({
      message: "上传成功。",
      path: targetRelative,
      size: writtenBytes
    });
  } catch (error) {
    if (tempFilePath) {
      await safeDelete(tempFilePath);
    }
    if (error && error.code === "UPLOAD_TOO_LARGE") {
      return sendError(res, error, 413);
    }
    sendError(res, error);
  }
});

app.get("/api/download-file", async (req, res) => {
  try {
    const relativePath = normalizeRelativePath(req.query.path || "");
    const absolutePath = resolveInsideStorage(relativePath);
    const stat = await fsp.stat(absolutePath);
    if (!stat.isFile()) {
      return sendError(res, new Error("目标不是文件。"), 400);
    }
    res.download(absolutePath, path.basename(relativePath));
  } catch (error) {
    sendError(res, error);
  }
});

app.get("/api/download-folder", async (req, res) => {
  try {
    const relativePath = normalizeRelativePath(req.query.path || "");
    const absolutePath = resolveInsideStorage(relativePath);
    const stat = await fsp.stat(absolutePath);
    if (!stat.isDirectory()) {
      return sendError(res, new Error("目标不是文件夹。"), 400);
    }

    const folderName = path.basename(relativePath || "root");
    const zipName = `${folderName}.zip`;
    res.setHeader("Content-Type", "application/zip");
    res.setHeader("Content-Disposition", `attachment; filename="${encodeURIComponent(zipName)}"`);

    const archive = archiver("zip", { zlib: { level: 9 } });
    archive.on("error", (err) => {
      throw err;
    });
    archive.pipe(res);
    archive.directory(absolutePath, folderName);
    await archive.finalize();
  } catch (error) {
    sendError(res, error);
  }
});

app.delete("/api/item", async (req, res) => {
  try {
    const relativePath = normalizeRelativePath(req.query.path || "");
    if (!relativePath) {
      return sendError(res, new Error("不允许删除存储根目录。"), 400);
    }

    const absolutePath = resolveInsideStorage(relativePath);
    const stat = await fsp.stat(absolutePath);
    if (stat.isDirectory()) {
      await fsp.rm(absolutePath, { recursive: true, force: false });
      return res.json({ message: "文件夹删除成功。", path: relativePath });
    }

    await fsp.unlink(absolutePath);
    res.json({ message: "文件删除成功。", path: relativePath });
  } catch (error) {
    sendError(res, error);
  }
});

app.use((err, _req, res, _next) => {
  sendError(res, err);
});

async function main() {
  await ensureDirectory(storageRoot);
  await ensureDirectory(logsDir);
  writeLog("INFO", "server booting", {
    storageRoot,
    listenHost,
    port,
    maxUploadBytes
  });

  app.listen(port, listenHost, () => {
    writeLog("INFO", "server started", {
      listen: formatListenLabel(listenHost, port),
      storageRoot,
      accessUrls: getAccessUrls(listenHost, port),
      logFile: logFilePath
    });
    console.log(`[File Server] Started: ${formatListenLabel(listenHost, port)}`);
    console.log(`[File Server] Storage: ${storageRoot}`);
    console.log(`[File Server] Max Upload: ${formatBytes(maxUploadBytes)}`);
    console.log(`[File Server] Log File: ${logFilePath}`);
    for (const url of getAccessUrls(listenHost, port)) {
      console.log(`[File Server] Access URL: ${url}`);
    }
  });
}

function requestLoggerMiddleware(req, res, next) {
  const startedAt = Date.now();
  res.on("finish", () => {
    writeLog("INFO", "request", {
      method: req.method,
      url: req.originalUrl,
      status: res.statusCode,
      durationMs: Date.now() - startedAt,
      ip: req.ip,
      contentLength: req.headers["content-length"] || null
    });
  });
  next();
}

function getStorageRoot() {
  const cliStorage = getCliArgValue("--storage") || getCliArgValue("-s");
  const envStorage = process.env.STORAGE_ROOT;
  const value = cliStorage || envStorage || path.join(__dirname, "storage");
  return path.resolve(value);
}

function getListenHost() {
  const cliHost = getCliArgValue("--host") || getCliArgValue("-H");
  const envHost = process.env.HOST;
  return cliHost || envHost || "0.0.0.0";
}

function getMaxUploadBytes() {
  const cli = getCliArgValue("--max-upload-bytes");
  const env = process.env.MAX_UPLOAD_BYTES;
  const value = Number(cli || env || 10 * 1024 * 1024 * 1024);
  if (!Number.isFinite(value) || value <= 0) {
    return 10 * 1024 * 1024 * 1024;
  }
  return Math.floor(value);
}

function getCliArgValue(key) {
  const index = process.argv.indexOf(key);
  if (index >= 0 && process.argv[index + 1]) {
    return process.argv[index + 1];
  }
  return null;
}

function getAccessUrls(host, listenPort) {
  if (host === "0.0.0.0" || host === "::") {
    const ips = getLanIPv4Addresses();
    return [`http://localhost:${listenPort}`, ...ips.map((ip) => `http://${ip}:${listenPort}`)];
  }
  return [`http://${host}:${listenPort}`];
}

function getLanIPv4Addresses() {
  const interfaces = os.networkInterfaces();
  const ips = [];

  for (const items of Object.values(interfaces)) {
    for (const item of items || []) {
      if (item.family === "IPv4" && !item.internal) {
        ips.push(item.address);
      }
    }
  }

  return [...new Set(ips)];
}

function formatListenLabel(host, listenPort) {
  if (host === "0.0.0.0" || host === "::") {
    return `all interfaces:${listenPort}`;
  }
  return `${host}:${listenPort}`;
}

function joinRelative(left, right) {
  const normalizedLeft = normalizeRelativePath(left);
  const normalizedRight = normalizeRelativePath(right);
  const joined = path.posix.join(normalizedLeft, normalizedRight);
  return normalizeRelativePath(joined);
}

function normalizeRelativePath(input) {
  const value = String(input || "").replace(/\\/g, "/").trim().replace(/^\/+/, "");
  if (!value || value === "." || value === "/") {
    return "";
  }
  const segments = value.split("/").filter((segment) => segment && segment !== ".");
  if (segments.some((segment) => segment === "..")) {
    throw new Error("路径不允许包含 ..");
  }
  return segments.join("/");
}

function resolveInsideStorage(relativePath) {
  const normalized = normalizeRelativePath(relativePath);
  const absolute = path.resolve(storageRoot, normalized);
  const relative = path.relative(storageRoot, absolute);
  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new Error("非法路径。");
  }
  return absolute;
}

async function ensureDirectory(dirPath) {
  await fsp.mkdir(dirPath, { recursive: true });
}

function sendError(res, error, explicitStatus) {
  const status = explicitStatus || error?.statusCode || 400;
  const message = error && error.message ? error.message : "服务器错误。";
  writeLog("ERROR", "request failed", {
    status,
    message,
    stack: error?.stack || null
  });
  if (!res.headersSent) {
    res.status(status).json({ error: message });
  }
}

async function safeDelete(filePath) {
  try {
    await fsp.rm(filePath, { force: true });
  } catch {
    // ignore cleanup errors
  }
}

function writeLog(level, message, meta) {
  const now = new Date().toISOString();
  const line = `${now} [${level}] ${message}${meta ? ` ${JSON.stringify(meta)}` : ""}\n`;
  try {
    if (!fs.existsSync(logsDir)) {
      fs.mkdirSync(logsDir, { recursive: true });
    }
    fs.appendFileSync(logFilePath, line, "utf8");
  } catch (error) {
    console.error("write log failed:", error.message);
  }
}

function formatBytes(bytes) {
  const num = Number(bytes || 0);
  if (num < 1024) return `${Math.round(num)} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  if (num < 1024 * 1024 * 1024) return `${(num / (1024 * 1024)).toFixed(1)} MB`;
  return `${(num / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}

main().catch((error) => {
  writeLog("ERROR", "server startup failed", { message: error.message, stack: error.stack });
  console.error(error);
  process.exit(1);
});
