# LAN 文件服务器

支持能力：

- 指定存储根路径
- 浏览器上传文件
- 浏览器上传整个文件夹（保留目录结构）
- 拖拽上传文件/文件夹
- 统一待上传列表预览后再上传
- 上传进度条（百分比、速率、ETA）
- 下载单个文件
- 下载整个文件夹（自动打包 zip）
- 删除文件/文件夹（自定义确认弹窗）
- 局域网访问（同网段设备可访问）
- 单棵目录树浏览（父目录下直接显示子目录和文件）

## 快速启动（手动命令）

```bash
npm install
node server.js --host 0.0.0.0 --storage /data/files
```

Windows 示例：

```powershell
node server.js --host 0.0.0.0 --storage D:\my-data
```

启动后访问：

- 本机：`http://localhost:3000`
- 局域网：`http://你的局域网IP:3000`

## 一键脚本

### Windows

- 启动：`start-server.bat`
- 停止：`stop-server.bat`

指定存储目录启动：

```powershell
start-server.bat D:\my-data
```

### macOS / Linux

- 启动：`./start-server.sh`
- 停止：`./stop-server.sh`

首次请先赋权：

```bash
chmod +x start-server.sh stop-server.sh
```

指定存储目录启动：

```bash
./start-server.sh /data/files
```

指定停止端口（默认 `3000`）：

```bash
./stop-server.sh 3000
```

## 可选配置

单文件上传上限（字节）：

```bash
node server.js --host 0.0.0.0 --storage /data/files --max-upload-bytes 21474836480
```

也可用环境变量 `MAX_UPLOAD_BYTES`。

## 使用说明

1. 进入页面后先确认“存储根目录”和“访问 URL”。
2. 在单棵目录树中展开/收起文件夹，父目录下可直接看到子目录和文件。
3. 点击目录节点可切换当前上传目录（页面会显示当前目录）。
4. 上传方式：
   - 选择文件、选择文件夹、或拖拽文件/文件夹后，都会先进入“待上传列表”；
   - 选择“文件夹”后会先出现自定义确认弹窗，再决定是否加入待上传列表；
   - 在待上传列表预览并可移除单项；
   - 点击“开始上传待选文件”统一上传。
5. 下载方式：
   - 文件点“下载”；
   - 文件夹点“下载”（自动 zip）。
6. 删除方式：
   - 文件或文件夹点“删除”，使用自定义确认弹窗二次确认。

## 日志与排障

- 服务日志路径：`logs/server.log`
- 每次请求、上传成功、错误堆栈都会写入日志
- 你反馈“报错”时，可直接把该日志给我，我会先按日志定位

## 注意事项

- 默认监听地址是 `0.0.0.0`，用于局域网访问。
- Windows 防火墙若拦截，请允许 `node.exe` 的专用网络访问。
- 为安全起见，不允许通过 `..` 跳出存储根目录。
- 不允许删除存储根目录本身。
