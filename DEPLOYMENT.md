# PhraseCraft 部署与验收

## 当前状态

当前支持本地运行，以及单实例 Docker + Caddy + 持久卷部署。尚未部署到公网，没有可交付的线上网址。用户选择零费用，暂不购买服务器或域名。

免费部署候选为 Cloudflare Workers + D1 与平台提供的子域名。该方案需要适配 Express 运行时与文件存储，目前尚未实施；不要把现有代码直接上传到纯静态托管并期待笔记与生成接口可用。

## 本地启动与登录

要求 Node.js 22+。从工程根目录执行：

```sh
npm run install:all
cp server/.env.example server/.env
```

在 `server/.env` 配置模型地址、密钥和模型名称，然后执行：

```sh
npm run setup:auth
npm run dev
```

打开 http://localhost:5173。密码设置工具会保存 scrypt 密码哈希与随机签名密钥，输入密码会在私人终端显示。重设密码会使旧会话失效。模型密钥和登录配置均不得提交到仓库。

生产构建本地预览使用 `npm run build` 与 `npm start`，打开 http://localhost:3001；相应将 `CLIENT_ORIGIN`、`APP_ORIGIN` 设为该地址。开发环境使用 http://localhost:5173。

## Docker 部署参考

仅在已有服务器或明确接受相关费用时使用本节。单独的服务器持续运行后，本机无需保持开机。

1. 安装 Docker Compose，将工程放到服务器。另行安全配置 `server/.env`，不要上传本机笔记、登录临时文件或前端 `.env`。
2. 设置登录哈希与签名密钥。可在有 Node.js 的私人终端运行密码设置工具，再安全配置到服务器。
3. 配置域名解析指向服务器，开放 TCP 80/443。
4. `server/.env` 中将 `CLIENT_ORIGIN`、`APP_ORIGIN` 都设为 `https://你的域名`，无尾部斜线。
5. 启动或更新：

```sh
SITE_DOMAIN=你的域名 docker compose -p lexicalchunk up -d --build
```

沿用同一 Compose 项目名，已有命名卷 `lexicalchunk_notebook` 才会被继续使用。Caddy 负责 HTTPS，Express 同源提供页面和 API。生产登录 Cookie 为 Secure/HttpOnly/SameSite=Strict，7 天有效。

只运行一个应用实例。文件存储不支持多个进程同时写入，不适用于无持久磁盘的函数平台。配置依据：[Docker volumes](https://docs.docker.com/engine/storage/volumes/)、[Caddy 自动 HTTPS](https://caddyserver.com/docs/automatic-https)。

## 数据与备份

本地默认 `server/data/notebook.json`，可通过 `DATA_DIR` 指定目录。Docker 使用独立命名卷内的 `/data/notebook.json`。写入先写临时文件并同步磁盘，再原子替换；请求在同进程内串行执行。

记录按 UUID 幂等保存。相同 ID 和内容的请求读取已有结果；内容冲突返回 409。删除后只保留 ID 墓碑，防止延迟的保存重试重新创建记录。

首次保存前文件尚不存在。已有数据可使用以下方式备份：

```sh
mkdir -p backups
docker compose -p lexicalchunk cp app:/data/notebook.json backups/notebook.json
```

建议定期保留带日期的备份，并复制至安全的异机存储；笔记含个人学习内容，备份文件不应上传到 GitHub。`server/.env` 另行安全备份。

恢复前停止服务，复制备份并恢复容器用户权限：

```sh
docker compose -p lexicalchunk stop app
docker compose -p lexicalchunk run --rm --no-deps --user root -v ./backups:/restore:ro app sh -c 'cp /restore/notebook.json /data/notebook.json && chown node:node /data/notebook.json && chmod 600 /data/notebook.json'
docker compose -p lexicalchunk start app
```

本地恢复则停止服务后将备份复制到 `server/data/notebook.json`。不要执行 `docker compose down -v`，该命令会删除数据卷。恢复早期备份也会恢复那个时间点的删除状态。

## 验证方式

```sh
npm test
npm run build
```

自动化测试不调用真实模型，覆盖流式分片、超时和错误、重试上限和取消、未登录拦截、保存去重、写失败重试、重新创建服务后读取与删除。

可选的真实模型验收：

```sh
npm run verify:real
```

该命令使用现有 `server/.env` 模型配置，发起一次真实生成，可能产生所配置模型的调用费用。测试使用临时登录身份与临时数据目录，验证并发保存、进程重启读取、新会话读取、删除后重启及未登录接口拦截。成功结果写入被 Git 忽略的 `verification-runs/latest/real-result.json`；结束时删除临时数据。默认使用端口 3097，可通过 `VERIFY_PORT` 覆盖。

已验证结果见 [STATUS.md](./STATUS.md)。接口自动化不等同于浏览器点击验收。

## 人工验收

1. 登录，输入 `actually`，等待生成完整结果，点击「保存到笔记本」，看到成功反馈。
2. 进入笔记本打开记录，核对原始输入、模式与完整输出。
3. 刷新页面、重启服务，再次打开相同记录。
4. 删除后刷新，确认记录消失；保存时连续点击或断网后重试应只产生一条记录。
5. 新浏览器会话未登录时不能读取笔记或调用模型。
6. 公网部署后，在另一台不同网络的电脑访问同一 HTTPS 网址，登录、读取旧记录并生成保存；第一台电脑刷新后应能读到新记录。
