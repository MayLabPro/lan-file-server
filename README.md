# LAN 文件服务器

局域网可访问的浏览器文件服务器，支持目录树浏览、上传队列、进度/速率/ETA、下载与删除。

## 功能

- 指定存储根路径
- 单棵目录树展示（父目录下直接显示子目录和文件）
- 选择文件 / 选择文件夹 / 拖拽加入待上传列表
- 上传前预览与移除待上传项
- 上传进度显示（百分比、实时速率、ETA、平均速率）
- 下载单文件 / 下载文件夹（自动 zip）
- 删除文件 / 文件夹（自定义确认弹窗）
- 局域网访问（`0.0.0.0` 监听）
- 请求日志与错误日志落盘

---

## 手动启动

```bash
npm install
node server.js --host 0.0.0.0 --storage /data/files
```

Windows 示例：

```powershell
npm.cmd install
node server.js --host 0.0.0.0 --storage D:\my-data
```

默认访问：

- 本机：`http://localhost:3000`
- 局域网：`http://你的局域网IP:3000`

---

## 一键脚本

### Windows

- 启动：`start-server.bat`
- 停止：`stop-server.bat`

指定存储目录启动：

```powershell
start-server.bat D:\my-data
```

停止指定端口（默认 `3000`）：

```powershell
stop-server.bat 3000
```

### macOS / Linux

- 启动：`./start-server.sh`
- 停止：`./stop-server.sh`

首次赋权：

```bash
chmod +x start-server.sh stop-server.sh
```

指定存储目录启动：

```bash
./start-server.sh /data/files
```

停止指定端口：

```bash
./stop-server.sh 3000
```

---

## 可选配置

- `--host`：监听地址（默认 `0.0.0.0`）
- `--storage`：存储根路径（默认项目下 `storage`）
- `--max-upload-bytes`：单文件上传上限（字节）

示例（20GB）：

```bash
node server.js --host 0.0.0.0 --storage /data/files --max-upload-bytes 21474836480
```

环境变量也可用：

- `PORT`（默认 `3000`）
- `HOST`（默认 `0.0.0.0`）
- `STORAGE_ROOT`
- `MAX_UPLOAD_BYTES`（默认 `10737418240`，即 10GB）

`start-server.sh` 额外支持：

- `AUTO_OPEN_BROWSER=0` 禁止自动打开浏览器

---

## 使用说明

1. 打开页面后先确认“存储根目录”和“访问 URL”。
2. 在目录树中展开/收起目录；点击目录节点可切换当前上传目录。
3. 上传流程：
   - 选择文件、选择文件夹、拖拽文件/文件夹都会先进入待上传列表；
   - 选择文件夹后会先弹自定义确认框再加入列表；
   - 在列表中可移除单项；
   - 点击“开始上传待选文件”统一上传。
4. 下载流程：
   - 文件节点点“下载”下载单文件；
   - 目录节点点“下载”下载该目录 zip。
5. 删除流程：
   - 文件或目录节点点“删除”，经确认后执行。

---

## 日志与排障

- 日志文件：`logs/server.log`
- 记录内容：
  - 服务启动信息
  - 每次请求（方法、URL、状态码、耗时等）
  - 上传成功记录
  - 错误信息与堆栈

如遇问题，优先查看日志末尾：

```bash
tail -n 100 logs/server.log
```

Windows：

```powershell
Get-Content .\logs\server.log -Tail 100
```

---

## 注意事项

- 禁止通过 `..` 跳出存储根目录。
- 不允许删除存储根目录本身。
- 如局域网访问失败，检查系统防火墙是否允许 `node` 网络访问。
