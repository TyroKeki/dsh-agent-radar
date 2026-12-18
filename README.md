# Agent 雷达（Agent radar）

一个本地 DSH 插件：在左侧栏和一张全局面板里，实时显示这个 DSH Host 里**正在工作的主 Agent 与子 Agent**，以及它们此刻在干什么。

![Agent 雷达在 DSH 中的实时面板](docs/screenshot.png)

> GitHub 仓库：<https://github.com/TyroKeki/dsh-agent-radar> · MIT 许可 · 已在 DSH 0.3.0-rc.2（Windows desktop profile）验证。

## 它显示什么

- **左侧栏入口**：`Agent 雷达`，行尾实时显示正在工作的 Agent 总数。折叠侧栏时数字贴在图标右上角。
- **实时总览**：正在工作总数、其中主 Agent 数、其中子 Agent 数，以及当前在线但空闲的 Agent 数。
- **实时任务树**：按会话分组。会话标题来自 Session 标题；根 Agent 标为「主 Agent (lead)」，它派出的本地子 Agent 缩进显示，并带有名字（如 `settings-ui`）和任务标签（如「设置页自定义按键面板」）。
- **当前活动**：每个 Agent 一行，实时显示当前状态：
  - `正在读取 / 写入 / 修改文件 …`、`正在执行命令 …`、`正在搜索 …`、`正在派出子 Agent …` 等工具动作，并附上工具参数里最有信息量的摘要（例如命令的说明、文件、搜索词、团队任务主题）；
  - 工具调用等待你批准时显示 `等待你批准：<工具>`（有权限原因时一并显示），批准或拒绝后自动恢复；
  - 模型正在生成可见回复时显示 `正在输出…` 和最新一段公开文本；
  - 等待模型、尚未调用工具时显示 `正在思考下一步…`；
  - 空闲的 Agent 显示 `空闲，等待新任务`。
- **已运行时长**：正在工作的 Agent 显示本轮已运行时间，每秒本地刷新。
- **空闲开关**：默认只展示有成员正在工作的会话及其树；点击「显示空闲（N）」可把所有在线空闲 Agent 一并展开。

## 从哪里看到

安装并启用后，在 DSH 左侧栏（「新会话 / 插件 / 自动化任务」那一列）会出现：

> ◉ Agent 雷达　● 5

点击它即可打开完整面板。行尾的 `5` 是当前正在工作的 Agent + 子 Agent 总数，面板内的数字与它保持一致。

## 数据来源与实时性

- **真实注册表**：Host 侧读取 `ctx.agents.list()`、`agent/status`、`agent/created`、`agent/disposed`。本地 in-process 子 Agent 也是注册表中的 Agent，因此会自然出现在同一棵树里。
- **真实日志**：订阅 `session/event` 折叠 `turn/start`、`step/start`、`assistant/message`、`tool/call`、`tool/result`、`turn/end`；没有待处理工具时以 `agent/status` 为准。子 Agent 的名字与标签来自父会话的 `subagentCatalog` 投影及子会话的 `subagent` 投影。
- **实时流**：`agent/assistant-stream` 的可见 `text-delta` 只用来生成 `正在输出…` 的公开文本摘要；`reasoning-delta` 只保留“正在思考”的布尔信号，**不读取、不保存、不显示模型的隐藏推理内容**。
- **传输**：Host 插件注册一个需要正常 DSH 登录态的 `GET /agent-radar/stream`（Server-Sent Events）。Client 插件在 React 组件里通过同源 `EventSource` 订阅；事件到达后立即更新整个面板和侧栏计数，不使用轮询。Host 每 15 秒发一次新鲜快照作为心跳；客户端若约 46 秒没收到任何快照，会判定停滞并主动断开、退避重连，而不是一直显示过期的「实时连接」。
- **只读观察**：不写入 Session、不改模型请求、不改工具权限、不控制或取消任何 Agent。插件停用或卸载后，页面入口、计数和 SSE 路由一起消失。

## 使用与失效

- 打开面板即可；切换会话不会影响它，因为它是全局面板，不是单个会话的侧栏。
- 后台有 Agent 在跑时，你正在看别的会话也能从左侧栏计数看到总数；点开面板看是谁、在干什么。
- 如果连接暂时断开，面板顶部会显示重连提示，并继续显示最后一份快照；Client 会按 1s → 1.7s → … 最长 8s 的退避自动重连，不会丢状态。
- 如果没有 Agent 在工作，会看到空状态和「显示空闲」开关；有新任务开始时自动出现，不需要刷新页面。

## 范围与限制

- 只展示**当前这个 DSH Host 进程**里登记的实时 Agent。其它机器、其它独立 DSH Host 进程，或者已经注销的离线子 Agent 不在此面板中（已结束的会话仍留在普通会话列表里）。
- 外部子 Agent（ACP、Codex、Claude Code 等 out-of-process 子任务）不拥有本地 Agent 行，不会被当作行显示。
- 「正在干什么」是 UI 层的近似分类：工具调用从进入 `tool/call` 到 `tool/result` 为止算执行中；模型开始流式输出可见文本算输出中；其余 running 阶段统一显示思考中。它不监控真实 CPU、子进程状态，也不预测下一步。
- 只支持自带 Web Client 的 DSH Desktop/Web 界面（`dsh.client.platform: "web"`）。需要 `webServer`、`agents`、`sessionProjections` 三个 Host 服务与 Client `slots`、`locale` 服务；不满足时插件按 Cordis 的常规注入规则不激活。
- 没有第三方依赖、没有构建步骤、没有安装脚本。

## 文件结构

| 文件 | 职责 |
| --- | --- |
| `index.js` | Host 入口：挂载 SSE 路由，监听实时事件并聚合快照 |
| `activity.js` | 纯函数：工具摘要、Session 事件折叠、流式帧过滤、阶段判定 |
| `client.js` | 浏览器模块：左侧栏图标/计数、全局面板、样式（只使用 `--dsw-alias-*` 颜色令牌）与本地化字典 |
| `cordis.patch.yml` | 向 profile 插入 `agent-radar` 行 |
| `locale/zh.json` `locale/en.json` | 插件管理器展示的标题与描述 |
| `icon.svg` | 原创雷达 + Agent 节点图标（36×36） |
| `tests/activity.test.mjs` | 纯函数与状态折叠测试 |
| `tests/host.test.mjs` | Host 快照聚合、子 Agent 树、SSE 首帧/推送与清理测试 |
| `tests/client-smoke.mjs` | 模块注册、字典与清单冒烟测试 |

## 安装

### 其他电脑：从 GitHub 安装

在 DSH Desktop 的 **插件 → 添加插件** 中输入本仓库的 Git 地址，安装并启用：

```text
https://github.com/TyroKeki/dsh-agent-radar
```

安装后若提示需要重启，或左侧栏还没有出现「Agent 雷达」入口，重启 DSH 即可。也可以在命令行管理的 profile 中执行：

```sh
dsh plugin --profile <profile> add https://github.com/TyroKeki/dsh-agent-radar
```

（Desktop 的 `desktop` profile 由桌面应用持有，请使用上面的界面安装。）也可以从 GitHub 页面下载 ZIP，解压后在 **插件 → 添加插件** 中填写解压目录的绝对路径。

- 已在 **DSH 0.3.0-rc.2（desktop profile，Windows）** 验证；`engines.dsh` 声明为 `>=0.3.0-rc.2 <0.4.0-0`。
- 需要带 Web Client 的 DSH Desktop/Web 界面和 `webServer`、`agents`、`sessionProjections` 三个 Host 服务。
- 纯 JavaScript，无第三方依赖、无构建步骤、无安装脚本，安装时不需要批准任何包脚本。

### 本机开发目录

在 DSH 的 **插件 → 添加插件** 中填写本目录的绝对路径，或由已授权的 `plugin_manager` 执行 `install_bundle`，`target` 指向本目录。

## 本地验证

在仓库目录中直接运行三个测试文件（需要 Node.js）：

```powershell
node tests/activity.test.mjs
node tests/host.test.mjs
node tests/client-smoke.mjs
```

没有全局 `node` 的 DSH Desktop 环境，可用随附的 Electron 运行时：

```powershell
$env:ELECTRON_RUN_AS_NODE = '1'
& "$env:DSH_NODE_EXECUTABLE" './tests/activity.test.mjs'
& "$env:DSH_NODE_EXECUTABLE" './tests/host.test.mjs'
& "$env:DSH_NODE_EXECUTABLE" './tests/client-smoke.mjs'
```
