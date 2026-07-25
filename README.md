# Chunk & Speak

**Turn words and sentences into speakable English.**  
An AI-powered lexical chunking tool for vocabulary deep dives, natural rewrites, and Chinese-to-English conversation.

**把单词和句子变成能说出口的英语。**  
面向中文母语学习者的 AI 语块学习工具：词汇精讲、地道口语改写、中文转自然对话表达。

[![License: MIT](https://img.shields.io/badge/License-MIT-amber.svg)](./LICENSE)
[![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=white)](https://react.dev/)
[![Streaming](https://img.shields.io/badge/LLM-Streaming-orange)](#)

<p align="center">
  <strong>试一句中文 · 拆一段英文 · 精讲一个词</strong><br/>
  <sub>流式输出 · 一键复制 · OpenAI 兼容（含智谱等）</sub>
</p>

---

## 为什么值得 Star？

| 痛点 | Chunk & Speak 怎么做 |
|------|----------------------|
| 词典只给释义，不会用 | **词汇精讲**：语气、搭配、误用提醒、可套用句型 |
| 长难句看懂但说不出来 | **语块拆解**：提取可复用语块 + 正式/随性双版本口语改写 |
| 中式英语尴尬 | **中文转口语**：意图理解 → 最推荐表达 → 日常/随性/礼貌三语气 |
| 工具又慢又封闭 | **真流式**打字机体验，自托管，Key 只留在后端 |

如果你也在用「语块 / 口语输出」学英语，欢迎 Star 关注后续：**历史记录 · 收藏语块 · 间隔复习**。

---

## 三种模式，自动识别

| 模式 | 你输入什么 | 你得到什么 |
|------|------------|------------|
| **词汇精讲** | `actually` / `work out` | 语感、词性表、高频搭配、近义对比、口语例句 |
| **语块拆解** | 英文句子或段落 | 语块表、必背搭配、自然/随性双改写、转化逻辑 |
| **中文转口语** | 中文或中英混合 | 意图分析、最推荐英文、三种语气、可复用语块与句型 |

也可以手动切换：**自动识别｜英文解析｜中文转口语**。

---

## 技术栈

| 层级 | 技术 |
|------|------|
| 前端 | React 18、Vite、Tailwind CSS、react-markdown、react-hot-toast、lucide-react |
| 后端 | Node.js、Express、OpenAI 兼容 Chat Completions API（流式） |

## 环境要求

- Node.js 18+
- npm 9+

## 安装

```bash
git clone https://github.com/seeyouqiuqiqu/chunk-and-speak.git
cd chunk-and-speak
npm run install:all
```

## 环境变量

### 后端 `server/.env`

```bash
cp server/.env.example server/.env
```

```env
AI_BASE_URL=https://api.openai.com/v1
AI_API_KEY=your_api_key_here
AI_MODEL=gpt-4.1-mini
PORT=3001
CLIENT_ORIGIN=http://localhost:5173
REQUEST_TIMEOUT_MS=15000
```

**智谱 AI 示例：**

```env
AI_BASE_URL=https://open.bigmodel.cn/api/paas/v4
AI_API_KEY=你的智谱Key
AI_MODEL=glm-4-flash
```

### 前端 `client/.env`

开发环境使用 Vite 代理时，可留空 `VITE_API_BASE_URL`；生产环境指向独立后端：

```env
VITE_API_BASE_URL=http://localhost:3001
```

> **安全提示：** 所有 `VITE_` 变量会暴露给浏览器，**禁止**在前端配置 API Key。密钥只能写在 `server/.env`。

## 本地开发

```bash
npm run dev
```

- 前端：http://localhost:5173
- 后端：http://localhost:3001

## 生产构建

```bash
npm run build    # 构建前端静态资源到 client/dist
npm run start    # 启动后端（需自行托管 client/dist 或使用 CDN）
```

## API 说明

### `POST /api/parse`

**请求：**

```json
{
  "text": "我今天可能会晚一点到。",
  "mode": "auto"
}
```

`mode` 可选：`auto` | `english` | `chinese_to_english`（或具体的 `vocabulary` / `chunk`）。

**成功：** `Content-Type: text/plain; charset=utf-8` 流式返回 Markdown；响应头 `X-Parse-Mode` 标明实际模式。

**错误（流式开始前）：**

```json
{ "error": "错误信息" }
```

| 状态码 | 含义 |
|--------|------|
| 400 | 输入不合法 |
| 429 | 上游限流 |
| 502 | 上游 AI 异常 |
| 504 | 首包超时 |
| 500 | 服务器错误 |

## 更换 OpenAI 兼容服务

只需修改 `server/.env`：

```env
AI_BASE_URL=https://your-provider.com/v1
AI_API_KEY=your_key
AI_MODEL=your-model-name
```

无需改动前端代码。

## 常见错误排查

| 现象 | 处理 |
|------|------|
| 启动报错「缺少必要环境变量」 | 检查 `server/.env` 是否配置 `AI_BASE_URL`、`AI_API_KEY`、`AI_MODEL` |
| 解析超时 | 检查网络；免费模型可能较慢，可换更快模型 |
| 429 限流 | 稍后再试或升级 API 套餐 |
| 前端无法请求后端 | 确认后端已启动；开发环境依赖 Vite 代理 `/api` |
| CORS 错误 | 确认 `CLIENT_ORIGIN` 与前端地址一致 |

## 安全说明

- API Key **仅**保存在后端 `server/.env`
- `.env` 已加入 `.gitignore`，切勿提交
- 前端通过后端代理调用大模型，不直接暴露密钥
- AI 返回的 Markdown 经 `rehype-sanitize` 过滤，不使用 `dangerouslySetInnerHTML`

## 项目结构

```text
chunk-and-speak/
├─ client/          # React 前端
├─ server/          # Express 后端
├─ package.json     # 根脚本（install:all / dev / build / start）
└─ README.md
```

## Roadmap

- [ ] 解析结果持久化到数据库（历史记录、收藏语块）
- [ ] 用户体系与多设备同步
- [ ] 语块复习模式（间隔重复）

## 贡献

欢迎 Issue / PR：修 bug、改文案、加模式、补测试都可以。若这个小工具帮到了你的口语练习，请给一个 **Star**，这是继续打磨最大的动力。

## License

MIT © [seeyouqiuqiqu](https://github.com/seeyouqiuqiqu)
