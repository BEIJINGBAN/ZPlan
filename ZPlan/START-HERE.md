# ZPlan v5.2 · Work 入口

解压到独立目录，在 Work 里打开含 AGENTS.md 的 ZPlan 文件夹。不要覆盖已有的工作目录或数据库。

## 立即预览

安装 Node.js 24（验证版本 24.24.0）。Windows 双击 start.cmd，或在项目根目录执行下方命令。无需 npm install。

    node scripts/dev.mjs

在浏览器打开 http://127.0.0.1:8192 ，第一次点「注册新账号」，用测试用的用户名和密码。按 Ctrl+C 停止。修改 web 内已有资源后刷新，改 Worker、生成器或迁移后重启。默认端口被占用时，在 PowerShell 先执行 $env:PORT=8193，再运行上述命令并访问新端口。

预览使用本机 Node SQLite 和 Worker 代码，数据在 .work/preview.db。开发适配器仅绑定本机，使用独立 HTTP Cookie，不对外部署。预览不运行 Go 代码，也不模拟托管平台的 MCP 配对身份。线上账号、任务不会随解压同步。没有预设管理员密码。

## 在新会话直接使用

> 这是已有的 ZPlan v5.2 项目。请先读 AGENTS.md、docs/HANDOFF.md 和 README.md，检查当前目录的实际代码与改动。先让本地预览跑起来，告诉我访问地址，再按我的新需求增量修改。保留现有功能和数据兼容性。说明改了哪些文件、如何验证、哪些没有验证。未经我要求不更新公网。

- 产品背景、文件分工、关键决定见 docs/HANDOFF.md。
- 构建、验证、迁移、回滚见 docs/OPERATIONS.md。
- 自部署和 API 原始说明见 README.md。
- 如需 Git 历史，在本目录初始化自己的仓库，先提交原始基线。包内不含原远端历史，.gitignore 会排除预编译程序及本地数据。
