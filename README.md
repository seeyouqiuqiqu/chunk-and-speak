# PhraseCraft

**读懂语块，积累表达，把想法说得自然。**

An English learning tool for vocabulary deep dives, lexical chunks, and natural Chinese-to-English expression. Built with React, Vite, and Express, with streaming generation and a personal notebook.

[![License: MIT](https://img.shields.io/badge/License-MIT-amber.svg)](./LICENSE)
[![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=white)](https://react.dev/)

## 功能

| 模式 | 输入示例 | 学习内容 |
|------|----------|----------|
| 词汇精讲 | `actually` / `work out` | 语感、搭配、近义表达、口语例句与使用提醒 |
| 语块拆解 | 英文句子或段落 | 可复用语块、自然与随性口语改写 |
| 中文转口语 | 想表达的中文 | 推荐表达、不同语气、可套用语块与句型 |

- 自动识别或手动选择模式，流式生成，支持取消与复制。
- 完整生成后保存原始输入、查询模式、完整输出与时间快照；笔记本浏览、阅读及删除不再调用模型。
- 保存请求幂等，支持失败重试；删除后延迟重试不会恢复记录。
- 单人密码登录，模型调用和笔记接口均需身份验证；密钥只保存在服务端。
- 模型临时拥堵时有限自动重试，区分限速、额度与账户问题。

## 快速开始

要求 Node.js 22+、npm 9+ 和 OpenAI 兼容模型服务配置。

```sh
git clone https://github.com/seeyouqiuqiqu/chunk-and-speak.git
cd chunk-and-speak
npm run install:all
cp server/.env.example server/.env
```

在 `server/.env` 填写 `AI_BASE_URL`、`AI_API_KEY`、`AI_MODEL`，然后设置个人登录密码：

```sh
npm run setup:auth
npm run dev
```

打开 http://localhost:5173，登录后体验 **输入 → 生成 → 保存到笔记本 → 打开记录**。

开发时前端通过 Vite 代理访问 `/api`，通常无需创建 `client/.env`。若需独立后端，可参考 `client/.env.example` 配置地址。不要将密钥放入 `VITE_` 变量。

### 常用命令

| 命令 | 用途 |
|------|------|
| `npm run dev` | 启动前后端开发服务 |
| `npm run setup:auth` | 设置或重设密码，同时更新会话签名密钥 |
| `npm test` | 运行本地协议、持久化和认证回归测试，不调用真实模型 |
| `npm run verify:real` | 使用本地模型配置验证真实生成、保存与进程重启读取，会调用模型 |
| `npm run build` | 构建前端 |
| `npm start` | 在同一服务提供页面和 API，默认端口 3001 |

使用 `npm start` 本地预览时，将 `CLIENT_ORIGIN` 和 `APP_ORIGIN` 都设为 `http://localhost:3001`。开发模式则使用 `http://localhost:5173`。

## 配置

配置模板见 [server/.env.example](./server/.env.example)。

| 配置项 | 说明 |
|--------|------|
| `AI_BASE_URL` / `AI_API_KEY` / `AI_MODEL` | 模型接口、服务端密钥和模型名称 |
| `AUTH_PASSWORD_HASH` / `SESSION_SECRET` | 密码设置工具生成，勿提交 |
| `CLIENT_ORIGIN` / `APP_ORIGIN` | 允许访问的页面来源，生产填写 HTTPS 网址，无尾部斜线 |
| `DATA_DIR` | 持久化目录，默认 `server/data`；生产必须挂载持久卷 |
| `REQUEST_TIMEOUT_MS` | 首个有效内容及流式停滞超时，默认 15000 毫秒 |
| `PORT` | API 与生产页面服务端口，默认 3001 |

## 数据与部署

当前使用单实例 Express 与原子替换 JSON 文件保存笔记。服务重启后仍可读取；重新部署时必须保留数据目录。笔记、备份、环境变量和本地验收输出均已加入忽略规则。

仓库附带 Docker + Caddy + 持久卷配置，详见 [DEPLOYMENT.md](./DEPLOYMENT.md)。目前没有公网部署地址。零费用部署候选为 Cloudflare Workers + D1，尚未完成运行时与存储适配；当前工程不能直接作为纯静态网站部署后保留全部功能。

## 接口

`GET /api/health` 提供基础健康检查。其他业务接口使用登录 Cookie：

| 方法与路径 | 功能 |
|------------|------|
| `POST /api/auth/login` | 使用 `{ "password": "..." }` 登录 |
| `GET /api/auth/session` | 检查登录状态 |
| `POST /api/auth/logout` | 清除浏览器登录 Cookie |
| `POST /api/parse` | 使用 `{ "text": "actually", "mode": "auto" }` 流式生成 |
| `GET /api/notes` | 按保存时间倒序列出笔记摘要 |
| `POST /api/notes` | 按结果 UUID 幂等保存快照 |
| `GET /api/notes/:id` | 读取完整快照 |
| `DELETE /api/notes/:id` | 删除记录 |

解析模式支持 `auto`、`english`、`chinese_to_english`，也支持具体的 `vocabulary`、`chunk`。流式响应头 `X-Parse-Mode` 返回实际模式。流开始后的错误通过错误标记传递，前端会显示失败状态并禁止保存未完成内容。

遇到 429 时，服务端对临时拥堵与限速最多自动重试两次；欠费、额度或模型权限问题需按具体提示处理。更换模型后重启服务，开发监听模式下仅修改 `.env` 也需手动重启。

## 工程结构

```text
client/                React 页面、笔记本与登录界面
server/src/            Express、认证、持久化与流式模型代理
server/scripts/        密码配置与真实模型验收工具
client/tests/          浏览器流式协议测试
server/tests/          模型重试、流式、认证与存储测试
compose.yaml           单实例容器与独立持久卷
DEPLOYMENT.md          部署、数据备份与人工验收
STATUS.md              已验证状态与待办
```

## License

MIT © [seeyouqiuqiqu](https://github.com/seeyouqiuqiqu)
