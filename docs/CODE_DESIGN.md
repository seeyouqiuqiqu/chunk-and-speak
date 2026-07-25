# Chunk & Speak — 代码逻辑与设计思想

> 本文档沉淀当前仓库（词汇精讲 / 语块拆解 / 中文转口语）的架构决策、数据流、边界处理与可改进点。  
> 面向后续维护者与本人复盘，不替代 README 的使用说明。

---

## 1. 整体架构

### 1.1 一句话概括

**前后端同仓、职责分离的流式 BFF（Backend for Frontend）**：浏览器从不直连大模型；Express 负责鉴权、模式分流、Prompt 硬编码与上游 SSE 转纯文本流；React 负责输入校验、流式消费与按模式拆分的 Markdown 富渲染。

### 1.2 目录与职责分层

```text
chunk-and-speak/
├─ package.json              # 根脚本：install:all / concurrently 启双端
├─ client/                   # 表现层（Vite + React 18）
│  └─ src/
│     ├─ App.jsx             # 编排：状态、超时、中止、快捷键
│     ├─ components/         # UI 原子与模式专用输出
│     ├─ services/parseApi.js# 网络适配：fetch + ReadableStream
│     ├─ utils/              # 纯函数：模式检测、Markdown 切段
│     └─ data/examples.js    # 按 UI 模式分组的示例语料
└─ server/                   # 接入层（Express）
   └─ src/
      ├─ app.js              # 启动、CORS、环境变量门禁
      ├─ prompts.js          # 三套 System/User Prompt（唯一真相源）
      ├─ wordUtils.js        # 模式检测算法（与前端规则对齐）
      └─ routes/parse.js     # /api/parse：校验 → 分流 → 流式代理
```

| 层 | 允许做什么 | 禁止做什么 |
|----|------------|------------|
| `client` | 交互、预校验、渲染、Abort | 持有 API Key、改 Prompt、直连 LLM |
| `server` | Key、Prompt、上游协议转换 | 信任前端传来的最终 mode 而不复核 |
| `prompts.js` | 定义模型行为与输出结构 | 被前端覆盖或经请求体注入 |

### 1.3 设计模式（实际用到的）

| 模式 | 落点 | 用意 |
|------|------|------|
| **BFF / 网关** | `routes/parse.js` | 隐藏 OpenAI 兼容协议细节，统一错误码与超时 |
| **策略模式** | `getPromptsForText(text, mode)` | 同一入口，按模式换 System/User Prompt |
| **外观（Facade）** | `parseTextStream` | 组件不关心 reader/decoder/错误标记 |
| **容器 / 展示分离** | `App` vs `InputPanel` / `OutputPanel` | App 管请求生命周期；子组件管展示 |
| **按模式拆分视图** | `VocabularySections` / `ChunkSections` / `ChineseToEnglishOutput` | 避免一个组件里堆满标题字符串 if-else |
| **双端同构规则** | `wordUtils`（client/server 各一份） | UI 预览标签与后端实际分流一致 |

### 1.4 为什么不用单体前端直连模型？

1. **密钥不能进 Vite 包**（`VITE_*` 会打进浏览器）。  
2. Prompt 是产品核心，必须后端硬编码，防止被改写或提示注入放大。  
3. 上游是 SSE（`data: {...}`），前端更适合消费「纯文本增量」；转换放在服务端一次完成。  
4. 可在服务端做长度限制、CORS 白名单、首包超时与断连取消上游，控制成本与滥用。

### 1.5 UI 模式 vs 最终解析模式

前端选择器是 **3 档 UI 意图**：

```text
auto | english | chinese_to_english
```

后端落到 **3 种执行策略**：

```text
vocabulary | chunk | chinese_to_english
```

映射关系：

```text
auto
  ├─ 含中文 → chinese_to_english
  ├─ 1～2 英文词 → vocabulary
  └─ ≥3 英文词 → chunk

english（用户强制「英文解析」）
  ├─ 1～2 英文词 → vocabulary
  └─ ≥3 英文词 → chunk
  （不再因含中文而切到中文模式；无英文词则 invalid）

chinese_to_english（用户强制）
  └─ 始终走中文转口语 Prompt
```

**设计思想**：用户意图（我想练中译英）与算法细分（这句英文该精讲还是拆语块）分层；手动选择优先于自动识别，但自动识别仍由后端复核，防止前端被篡改。

---

## 2. 核心逻辑

### 2.1 端到端数据流

```text
┌─────────────┐  text + uiMode   ┌──────────────┐  OpenAI 兼容 SSE  ┌─────────┐
│  InputPanel │ ───────────────► │ POST /api/   │ ─────────────────► │  LLM    │
│  ModeSelector│                 │ parse        │ ◄───────────────── │         │
└─────────────┘                  └──────┬───────┘   delta.content    └─────────┘
       ▲                                │
       │ 预览标签                         │ X-Parse-Mode + text/plain 流
       │ detectParseMode                  ▼
┌──────┴──────┐  onChunk / onMode  ┌──────────────┐  splitMainSections  ┌────────────┐
│    App      │ ◄───────────────── │ parseApi.js  │ ──────────────────► │ Output*    │
│ Abort/超时  │                    └──────────────┘                     │ 按 mode 渲染│
└─────────────┘                                                         └────────────┘
```

关键步骤：

1. **前端预校验**：空内容、超长、`detectParseMode === invalid` → Toast，不发请求。  
2. **请求体**：`{ text, mode: uiMode }`。`mode` 是「用户意图」，不是最终策略名（除强制 `chinese_to_english`）。  
3. **后端再检测**：`detectParseMode(text, requestedMode)` → 最终 `vocabulary|chunk|chinese_to_english`。  
4. **选 Prompt**：`getPromptsForText` → `systemPrompt` + `userPrompt`（用户文本包在 `<<<USER_TEXT_*>>>` 分隔符内）。  
5. **上游流**：`stream: true`；服务端解析 SSE，只把 `choices[0].delta.content` 写入响应体。  
6. **响应头**：`X-Parse-Mode` + `Access-Control-Expose-Headers`，供浏览器读取。  
7. **前端累加**：`setContent(prev => prev + chunk)`，靠真实流实现「打字机」，不人为拆字延迟。  
8. **渲染**：按 `parseMode` 分发到词汇 / 语块 / 中译英组件；Markdown 用 `react-markdown + remark-gfm + rehype-sanitize`。

### 2.2 模式检测算法（`detectParseMode`）

伪代码：

```text
function detectParseMode(text, requestedMode = "auto"):
  if requestedMode not in allowed: throw
  if !hasMeaningfulContent(text): return "invalid"

  if requestedMode in {vocabulary, chunk, chinese_to_english}:
    return requestedMode          # 显式强制

  if requestedMode == "english":
    n = countEnglishWords(text)
    if 1 <= n <= 2: return "vocabulary"
    if n >= 3: return "chunk"
    return "invalid"              # 例如纯中文却选了英文解析

  # auto
  if containsChinese(text): return "chinese_to_english"
  n = countEnglishWords(text)
  if 1 <= n <= 2: return "vocabulary"
  if n >= 3: return "chunk"
  return "invalid"
```

**英文词计数**（刻意简单）：

```js
/[A-Za-z]+(?:['’-][A-Za-z]+)*/g
```

- `don't` / `well-known` 计为 **1** 词（连字符与撇号附着）。  
- `work out` 计为 **2** 词 → 词汇精讲（短语整体讲解）。  
- **不是**语言学分词器；目标是稳定、可双端复制的启发式规则。

**中文判定**：

```js
/[\u3400-\u4DBF\u4E00-\u9FFF]/
```

含任一汉字（含扩展 A）即偏向中文转口语；中英混合（`和 coach 讨论`）同样走中文模式，并在 Prompt 中要求保留有意义的英文术语。

**有意义内容**：去掉空白与 Unicode 标点/符号后非空，用于拒绝 `……`、`123` 夹杂纯标点等。

### 2.3 Prompt 策略与输出契约

三套 Prompt 共享思想：**固定 Markdown 模块标题 = 前端解析契约**。

| 模式 | 模块数 | 前端特殊处理 |
|------|--------|----------------|
| `vocabulary` | 6 | 搭配/例句卡片；推荐句型琥珀色卡 |
| `chunk` | 5 | 模块 4 拆成蓝/绿口语版本卡 |
| `chinese_to_english` | 6 | 最推荐强调卡；三语气色卡；句型卡 |

`prompts.js` 中用户原文用分隔符包裹，降低「把用户输入当系统指令」的风险；System Prompt 始终单独一条 message，优先级高于 user。

### 2.4 Markdown 切段与富渲染

`splitMainSections`：

```text
按 /(?=^##\s+\d+\.)/m 切开
→ { index, title, body, raw }
```

流式过程中标题可能尚未写完：组件必须容忍「半截 Markdown」——表格未闭合时 GFM 可能渲染怪异，生成结束后自然恢复。这是刻意选择：**不缓冲到完整再显示**，优先首字节体验。

模式专用解析（示例）：

- `parseOralVersions`：语块模式「版本一 / 版本二」  
- `parseToneVersions`：中译英「自然日常 / 随性 / 礼貌」  
- `extractLabeledEnglish`：取 `**英文表达：**` 后段落供复制  
- `parsePatternCards`：按 `**句型：**` 切卡片  

**设计思想**：模型输出结构尽量「人类可读 + 机器可切」；前端用轻量正则，不引入 AST 级 Markdown 重写器，降低复杂度。

### 2.5 流式代理的协议转换

上游（智谱 / OpenAI 兼容）：

```text
data: {"choices":[{"delta":{"content":"##"}}]}
data: [DONE]
```

下游（本项目约定）：

```text
Content-Type: text/plain; charset=utf-8
正文：直接拼接的 UTF-8 文本
出错（已开流）：\n\n[STREAM_ERROR]可读中文错误
```

前端只认纯文本与 `[STREAM_ERROR]`，不必懂 SSE。

---

## 3. 边界处理

### 3.1 输入边界

| 场景 | 行为 |
|------|------|
| 空串 / 仅空白 | 前后端拒绝；文案随 UI 模式变化 |
| 仅标点 `……` | `hasMeaningfulContent` → invalid |
| 纯数字 `12345` | 无中文且 0 英文词 → invalid |
| 纯中文短词 `随便` | auto → 中文转口语（允许歧义讲解） |
| 中英混合 | auto → 中文转口语 |
| 英文 1～2 词 | vocabulary |
| `well-known` / `don't` | 计 1 词 → vocabulary |
| `> 10000` 字符 | 拒绝（防滥用） |
| UI=英文解析 + 输入大量中文 | Toast 建议切换，**不强制**；若无英文词则 invalid |

### 3.2 网络与流生命周期

| 场景 | 处理 |
|------|------|
| 首包 15s 未到 | 前端 Abort；后端上游 Abort → 504 或流内 `[STREAM_ERROR]` |
| 用户点「停止」 | `AbortController.abort()`；`userStoppedRef` 区分「主动停」与「超时」，避免误报超时 Toast |
| 浏览器关页 / 取消 | **监听 `res.on('close')`，不是 `req.on('close')`**（见下） |
| 上游 429 | 映射 429 +「当前请求较多」 |
| 上游 401/5xx | 映射 502，前端通用「服务不可用」（不泄露 Key） |
| 流已开始后出错 | 追加 `[STREAM_ERROR]…`；前端裁掉标记后 Toast，可保留 partial |

#### 关键踩坑：`req.close` vs `res.close`

在 Node/Express 中，请求体读完后 **`req` 常会触发 `close`**，并不代表客户端断开。若用 `req.on('close')` 去 `abort` 上游，会出现「一请求就被取消 → 前端永远超时」。正确做法是监听 **`res` 关闭**，且在 `res.writableEnded` 时跳过。

### 3.3 渲染边界

| 场景 | 处理 |
|------|------|
| 流式半截表格 / 未闭合强调 | 允许短暂错乱；不抛异常拖垮 React |
| 模型漏模块 / 改标题 | `inferModeFromSections` 兜底猜模式；切段失败则整篇 Markdown 直渲 |
| 复制空内容 | Toast「暂无可复制内容」 |
| XSS | 禁止 `dangerouslySetInnerHTML`；统一 `rehype-sanitize` |

### 3.4 安全边界

- API Key 仅 `server/.env`，启动时缺变量则 `process.exit(1)`。  
- CORS 白名单 `CLIENT_ORIGIN`。  
- JSON body `limit: '32kb'`。  
- 错误响应不回传堆栈、环境变量、Key。  
- 用户文本与指令分离（分隔符 + 独立 system message）。

---

## 4. 性能考虑

### 4.1 时间维度

| 环节 | 复杂度 / 成本 | 说明 |
|------|----------------|------|
| `countEnglishWords` / 中文检测 | **O(n)** 正则扫描，n=输入长度 | n≤1e4，可忽略 |
| `detectParseMode` | O(n) | 前后端各算一次，换 UI 一致性 |
| SSE 解析循环 | O(总输出 token) | 行缓冲 `split('\n')`，尾部半行保留 |
| `splitMainSections` | O(m)，m=已生成 Markdown 长度 | **每次 `content` 更新都重算**（见下） |
| 大模型调用 | 主导延迟 | 首包超时 15s；总时长不设死上限（避免误杀长生成） |

### 4.2 空间维度

- 服务端：**不落盘、不攒全量再返回**；边读上游边 `res.write`，内存主要是一行 SSE 缓冲。  
- 前端：`content` 字符串随流增长；另有 `full` 在 `parseApi` 内用于错误标记检测——与 React state 有一份重叠，换简单正确性。  
- Prompt：三套模板常驻模块作用域，体积可接受。

### 4.3 已知热点与取舍

1. **流式过程中反复 `splitMainSections(content)`**  
   - 代价：输出变长时每帧 O(m)。  
   - 取舍：实现简单；典型一次解析数 KB～十余 KB Markdown，现代设备可接受。  
   - 改进方向：增量切段、或 `startTransition` 降低输入卡顿（若以后输出显著变长）。

2. **不人为 throttle `setContent`**  
   - 高频 `onChunk` 可能导致多次 render。  
   - 取舍：优先实时感；若掉帧可改为 rAF 合并写入。

3. **上游取消**  
   - 断连立即 abort，避免用户已离开仍烧 token（成本优化重于吞吐）。

4. **concurrently 双进程开发**  
   - Vite HMR 与 `node --watch` 分离，改 Prompt 不必整页重装依赖。

### 4.4 复杂度直觉

对本项目而言，**瓶颈几乎总是 LLM 网络与生成速度**，本地 CPU 算法均为线性且输入有硬顶。优化重点应放在：超时策略、取消上游、流式首包，而不是微优化正则。

---

## 5. 最佳实践与改进建议

### 5.1 当前代码风格（值得保持）

1. **密钥与 Prompt 永不进前端**。  
2. **模式检测双端对齐**（改规则必须改两处或抽共享包）。  
3. **错误对用户友好、对日志克制**。  
4. **流式真实增量**，不做假打字机。  
5. **按业务模式拆输出组件**，控制 `OutputPanel` 膨胀。  
6. **显式 Abort + 首包超时**，并区分用户停止与超时。  
7. **Markdown 安全默认开启**。

### 5.2 建议的演进（按优先级）

| 优先级 | 建议 | 原因 |
|--------|------|------|
| P0 | 将 `wordUtils` 抽到 `shared/` 并用打包或简单复制脚本同步 | 避免 client/server 规则漂移 |
| P0 | 为 `detectParseMode` / `countEnglishWords` 加单元测试 | 规则是产品核心，用例已在需求文档中列出 |
| P1 | `OutputPanel` 完全变成薄路由：`VocabularyOutput` / `ChunkOutput` / `ChineseToEnglishOutput` 三个文件 | 与 `add_feature_02` 建议对齐，降低单文件复杂度 |
| P1 | 解析结果本地持久化（SQLite）再可选同步 Notion | 已有产品路线图；便于历史与重试 |
| P2 | 流式 Markdown 用 `useDeferredValue(content)` | 减轻长文生成时的主线程压力 |
| P2 | 上游 SDK 化（官方 OpenAI SDK） | 统一超时、重试、错误类型（可选） |
| P3 | Prompt 版本号写入响应头或日志 | 方便对比模型行为回归 |

### 5.3 修改 Prompt 时的纪律

1. **不要改模块标题文字**（或同时改前端切段正则）。标题是 API 契约。  
2. 表格列名变更需同步 CSS/渲染假设。  
3. 新增模式：`prompts.js` + `detectParseMode` + UI 选择器 + 独立 Output 组件 + `X-Parse-Mode` 枚举，缺一不可。  
4. 需求类 md（`lexical_chunk.md` / `add_feature_*.md`）保持 **gitignore**，避免把未发布产品说明推上公开仓库。

### 5.4 提交与协作注意

- 勿提交 `.env`。  
- 关闭 Cursor Attribution，避免 `Co-authored-by: Cursor` 进入 contributors。  
- 公开仓库前确认无真实 Key、无内部需求文档。

---

## 6. 附录：关键文件速查

| 文件 | 一句话 |
|------|--------|
| `server/src/app.js` | 环境门禁、CORS、挂载路由 |
| `server/src/routes/parse.js` | 校验、分流、SSE→文本流、断连取消 |
| `server/src/prompts.js` | 三套硬编码 Prompt |
| `server/src/wordUtils.js` | 模式检测权威实现（后端） |
| `client/src/App.jsx` | 请求生命周期编排 |
| `client/src/services/parseApi.js` | 流读取与错误标记 |
| `client/src/utils/wordUtils.js` | 模式检测（前端镜像）+ 文案 |
| `client/src/utils/markdownSections.js` | 模块切分与卡片解析 |
| `client/src/components/OutputPanel.jsx` | 按模式分发渲染 |
| `client/src/components/ChineseToEnglishOutput.jsx` | 中译英专用 UI |

---

## 7. 修订记录

| 日期 | 说明 |
|------|------|
| 2026-07-25 | 初版：覆盖三模式架构、流式数据流、边界与性能取舍 |

*— 完 —*
