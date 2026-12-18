/* global window, EventSource, location */
/**
 * Agent Radar Client half.
 *
 * A build-free browser module for the DSH Web Client module loader. It adds a
 * global left-sidebar entry, a live count beside that entry, and a full central
 * dashboard. Data arrives as same-origin Server-Sent Events from the Host half.
 */
window.__ModuleLoader__.load({
  id: '@local/dsh-agent-radar',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const NS = 'agentRadar'
    const PANEL_ID = 'agent-radar'
    const STREAM_URL = '/agent-radar/stream'

    const ZH = {
      panel: 'Agent 雷达',
      title: 'Agent 雷达',
      subtitle: '跨所有会话实时查看正在工作的主 Agent 与子 Agent——谁在忙、在忙什么，一眼看清。',
      live: '实时连接',
      connecting: '正在连接…',
      reconnecting: '连接中断，正在重连…',
      unavailable: '暂时无法连接实时数据',
      retrying: '正在自动重试…',
      staleBanner: '实时连接中断，下面是最后收到的数据。',
      updatedAt: '更新于 {time}',
      statsLabel: '实时总览',
      statRunning: '正在工作',
      statRoots: '主 Agent',
      statSubs: '子 Agent',
      statIdle: '空闲',
      sectionTitle: '实时任务树',
      sectionHint: '按会话分组，缩进的是它派出的子 Agent',
      showIdle: '显示空闲（{count}）',
      hideIdle: '隐藏空闲',
      groupRunning: '{count} 个工作中',
      groupIdle: '全部空闲',
      untitled: '未命名会话',
      rootRole: '主 Agent',
      subRole: '子 Agent',
      subFallback: '子 Agent',
      idle: '空闲，等待新任务',
      thinking: '正在思考下一步…',
      writing: '正在输出…',
      parallelMore: '另有 {count} 项并行中',
      elapsedTitle: '本轮已运行 {time}',
      elapsedShort: '已运行 {time}',
      toolWorking: '正在{tool}',
      toolGeneric: '正在使用 {tool}',
      'verb.read': '读取',
      'verb.write': '写入',
      'verb.edit': '编辑',
      'verb.apply_patch': '修改文件',
      'verb.str_replace_editor': '编辑文件',
      'verb.pwsh': '执行命令',
      'verb.bash': '执行命令',
      'verb.shell': '执行命令',
      'verb.terminal': '操作终端',
      'verb.grep': '搜索',
      'verb.glob': '查找文件',
      'verb.web_search': '搜索网页',
      'verb.web_fetch': '读取网页',
      'verb.subagent': '派出子 Agent',
      'verb.subagent_fork': '派出子 Agent',
      'verb.send_message': '给队友发消息',
      'verb.wait_agent': '等待子 Agent',
      'verb.team_task_create': '创建团队任务',
      'verb.team_task_update': '更新团队任务',
      'verb.team_task_get': '查看团队任务',
      'verb.team_task_list': '查看团队任务',
      'verb.job_output': '查看后台任务',
      'verb.job_kill': '取消后台任务',
      'verb.todo_write': '更新待办',
      'verb.skill': '加载技能',
      'verb.read_image': '查看图片',
      'verb.present': '展示交付物',
      'verb.run_code': '执行代码',
      'verb.ask_user_question': '询问用户',
      'verb.list_agents': '查看队友',
      'verb.cua_run_code': '执行代码',
      'verb.plugin_manager': '管理插件',
      'verb.cordis_inspect': '检查运行时',
      'verb.schedule_create': '创建定时任务',
      'verb.schedule_list': '查看定时任务',
      'verb.schedule_update': '更新定时任务',
      'verb.schedule_delete': '删除定时任务',
      awaitingApproval: '等待你批准：{tool}',
      emptyAllTitle: '暂时没有实时 Agent',
      emptyAllHint: '打开一个会话并发送消息后，这里会显示它的运行状态。',
      emptyTitle: '现在没有 Agent 在工作',
      emptyHint: '一有会话开始执行任务，这里会自动出现它和它的子 Agent。',
      footer: '数据来自本机 DSH 运行时，实时推送 · 不显示模型的隐藏推理。',
      liveCountA11y: '{count} 个 Agent 正在工作',
    }

    const EN = {
      panel: 'Agent radar',
      title: 'Agent radar',
      subtitle: 'See every working main agent and subagent across all sessions, live — who is busy and what they are doing at a glance.',
      live: 'Live',
      connecting: 'Connecting…',
      reconnecting: 'Connection lost — reconnecting…',
      unavailable: 'Live data is temporarily unavailable',
      retrying: 'Retrying automatically…',
      staleBanner: 'The live connection dropped. Showing the last data received.',
      updatedAt: 'Updated {time}',
      statsLabel: 'Live overview',
      statRunning: 'Working',
      statRoots: 'Main agents',
      statSubs: 'Subagents',
      statIdle: 'Idle',
      sectionTitle: 'Live task tree',
      sectionHint: 'Grouped by session; indented rows are subagents it started',
      showIdle: 'Show idle ({count})',
      hideIdle: 'Hide idle',
      groupRunning: '{count} working',
      groupIdle: 'All idle',
      untitled: 'Untitled session',
      rootRole: 'Main agent',
      subRole: 'Subagent',
      subFallback: 'Subagent',
      idle: 'Idle, waiting for new work',
      thinking: 'Thinking about the next step…',
      writing: 'Writing a response…',
      parallelMore: '+{count} more in parallel',
      elapsedTitle: 'Running for {time}',
      elapsedShort: 'Running {time}',
      toolWorking: '{tool}…',
      toolGeneric: 'Using {tool}',
      'verb.read': 'Reading',
      'verb.write': 'Writing',
      'verb.edit': 'Editing',
      'verb.apply_patch': 'Editing',
      'verb.str_replace_editor': 'Editing',
      'verb.pwsh': 'Running a command',
      'verb.bash': 'Running a command',
      'verb.shell': 'Running a command',
      'verb.terminal': 'Using a terminal',
      'verb.grep': 'Searching',
      'verb.glob': 'Finding files',
      'verb.web_search': 'Searching the web',
      'verb.web_fetch': 'Reading a web page',
      'verb.subagent': 'Starting a subagent',
      'verb.subagent_fork': 'Starting a subagent',
      'verb.send_message': 'Messaging a teammate',
      'verb.wait_agent': 'Waiting for a subagent',
      'verb.team_task_create': 'Creating a team task',
      'verb.team_task_update': 'Updating a team task',
      'verb.team_task_get': 'Reading a team task',
      'verb.team_task_list': 'Listing team tasks',
      'verb.job_output': 'Checking a background job',
      'verb.job_kill': 'Cancelling a background job',
      'verb.todo_write': 'Updating the todo list',
      'verb.skill': 'Loading a skill',
      'verb.read_image': 'Viewing an image',
      'verb.present': 'Presenting deliverables',
      'verb.run_code': 'Running code',
      'verb.ask_user_question': 'Asking the user',
      'verb.list_agents': 'Checking teammates',
      'verb.cua_run_code': 'Running code',
      'verb.plugin_manager': 'Managing plugins',
      'verb.cordis_inspect': 'Inspecting the runtime',
      'verb.schedule_create': 'Creating a scheduled task',
      'verb.schedule_list': 'Listing scheduled tasks',
      'verb.schedule_update': 'Updating a scheduled task',
      'verb.schedule_delete': 'Deleting a scheduled task',
      awaitingApproval: 'Waiting for your approval: {tool}',
      emptyAllTitle: 'No live agents yet',
      emptyAllHint: 'Open a session and send a message; its live activity will show up here.',
      emptyTitle: 'No agents are working right now',
      emptyHint: 'As soon as a session starts a task, it and its subagents will appear here automatically.',
      footer: 'Data comes from this machine’s DSH runtime over a live connection · Model hidden reasoning is never shown.',
      liveCountA11y: '{count} agents working',
    }

    const VERB_KEYS = {
      read: 'read', write: 'write', edit: 'edit', apply_patch: 'apply_patch',
      str_replace_editor: 'str_replace_editor', pwsh: 'pwsh', bash: 'bash',
      shell: 'shell', terminal: 'terminal', grep: 'grep', glob: 'glob',
      web_search: 'web_search', web_fetch: 'web_fetch', subagent: 'subagent',
      subagent_fork: 'subagent_fork', send_message: 'send_message',
      wait_agent: 'wait_agent', team_task_create: 'team_task_create',
      team_task_update: 'team_task_update', team_task_get: 'team_task_get',
      team_task_list: 'team_task_list', job_output: 'job_output',
      job_kill: 'job_kill', todo_write: 'todo_write', skill: 'skill',
      read_image: 'read_image', present: 'present', run_code: 'run_code',
      ask_user_question: 'ask_user_question', list_agents: 'list_agents',
      cua_run_code: 'cua_run_code',
      plugin_manager: 'plugin_manager', cordis_inspect: 'cordis_inspect',
      schedule_create: 'schedule_create', schedule_list: 'schedule_list',
      schedule_update: 'schedule_update', schedule_delete: 'schedule_delete',
    }

    /* Only colour tokens from the live Theme registry are used here. */
    const CSS = `
.ar-page {
  position: relative;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  overflow: auto;
  box-sizing: border-box;
  color: var(--dsw-alias-label-primary);
  background: var(--dsw-alias-bg-base);
  font-size: 14px;
  line-height: 1.55;
}
.ar-page *, .ar-page *::before, .ar-page *::after { box-sizing: border-box; }
.ar-sr {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
.ar-content {
  width: 100%;
  max-width: calc(960px + 2 * clamp(24px, 4vw, 48px));
  min-height: 100%;
  margin: 0 auto;
  padding: 0 clamp(24px, 4vw, 48px) 44px;
  display: flex;
  flex-direction: column;
}
@media (max-width: 767px) { .ar-content { padding-left: 20px; padding-right: 20px; } }

.ar-header {
  width: 100%;
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px 24px;
  padding-top: 28px;
  margin-bottom: 20px;
}
.ar-brand { display: flex; align-items: flex-start; gap: 12px; min-width: 0; }
.ar-brandMark {
  flex: none;
  width: 36px;
  height: 36px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 11px;
  color: var(--dsw-alias-brand-primary);
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, var(--dsw-alias-bg-layer-1));
  border: 1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 28%, transparent);
}
.ar-title { margin: 0; font-size: 20px; line-height: 28px; font-weight: 600; letter-spacing: .01em; }
.ar-subtitle { margin: 4px 0 0; max-width: 620px; color: var(--dsw-alias-label-secondary); font-size: 13px; line-height: 1.55; }

.ar-conn {
  flex: none;
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 7px;
  min-height: 30px;
  padding: 4px 11px;
  border-radius: 999px;
  border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 20px;
  white-space: nowrap;
}
.ar-connDot { flex: none; width: 7px; height: 7px; border-radius: 50%; background: var(--dsw-alias-state-warn-primary); }
.ar-conn--live .ar-connDot { background: var(--dsw-alias-state-success-primary); animation: ar-pulse 2.2s ease-out infinite; }
.ar-conn--live { color: var(--dsw-alias-label-primary); }
.ar-conn--unavailable .ar-connDot { background: var(--dsw-alias-state-error-primary); }
.ar-connSep { width: 1px; height: 12px; margin: 0 2px; background: var(--dsw-alias-border-l1); }
.ar-updated { color: var(--dsw-alias-label-secondary); font-variant-numeric: tabular-nums; }

.ar-banner {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 16px;
  padding: 10px 14px;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-state-warn-primary) 40%, var(--dsw-alias-border-l1));
  border-radius: 10px;
  background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 9%, var(--dsw-alias-bg-layer-1));
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
  line-height: 20px;
}
.ar-banner svg { flex: none; color: var(--dsw-alias-state-warn-primary); }

.ar-stats {
  display: grid;
  grid-template-columns: 1.25fr 1fr 1fr 1fr;
  gap: 12px;
  margin-bottom: 26px;
}
@media (max-width: 720px) { .ar-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
.ar-stat {
  position: relative;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
  padding: 15px 17px 14px;
  border-radius: 14px;
  border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1);
}
.ar-stat--primary {
  border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 38%, var(--dsw-alias-border-l1));
  background:
    radial-gradient(circle at 96% 4%, color-mix(in srgb, var(--dsw-alias-brand-primary) 16%, transparent) 0, transparent 46%),
    linear-gradient(135deg, color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, var(--dsw-alias-bg-layer-1)), var(--dsw-alias-bg-layer-1) 70%);
}
.ar-stat--primary::after {
  content: '';
  position: absolute;
  right: -29px;
  top: -31px;
  width: 108px;
  height: 108px;
  border-radius: 50%;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 24%, transparent);
  box-shadow: 0 0 0 13px color-mix(in srgb, var(--dsw-alias-brand-primary) 7%, transparent);
  pointer-events: none;
}
.ar-statValue {
  position: relative;
  z-index: 1;
  font-size: 34px;
  line-height: 1.14;
  font-weight: 650;
  letter-spacing: -.02em;
  font-variant-numeric: tabular-nums;
  color: var(--dsw-alias-label-primary);
}
.ar-stat--primary .ar-statValue { color: var(--dsw-alias-brand-primary); }
.ar-statLabel { position: relative; z-index: 1; color: var(--dsw-alias-label-secondary); font-size: 12.5px; line-height: 19px; }
.ar-stat--idle .ar-statValue { color: var(--dsw-alias-label-secondary); }

.ar-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px 14px;
  margin-bottom: 11px;
}
.ar-toolbar h2 { margin: 0; font-size: 14px; line-height: 24px; font-weight: 600; }
.ar-sectionHint { margin-left: 8px; color: var(--dsw-alias-label-secondary); font-size: 12px; font-weight: 400; }
.ar-toggle {
  appearance: none;
  flex: none;
  padding: 4px 12px;
  border-radius: 999px;
  border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  font-size: 12px;
  line-height: 20px;
  cursor: pointer;
}
.ar-toggle:hover { color: var(--dsw-alias-label-primary); border-color: var(--dsw-alias-border-l2); }
.ar-toggle:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.ar-toggle[aria-pressed='true'] {
  color: var(--dsw-alias-brand-primary);
  border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 38%, var(--dsw-alias-border-l1));
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, var(--dsw-alias-bg-layer-1));
}

.ar-groups { display: flex; flex-direction: column; gap: 12px; }
.ar-group {
  overflow: hidden;
  border-radius: 14px;
  border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1);
}
.ar-groupHead {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 11px 16px;
  border-bottom: 1px solid var(--dsw-alias-border-l1);
  background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 52%, transparent);
}
.ar-groupTitleWrap { display: flex; align-items: center; gap: 9px; min-width: 0; }
.ar-groupMark { flex: none; width: 4px; height: 16px; border-radius: 999px; background: var(--dsw-alias-brand-primary); opacity: .9; }
.ar-groupTitle { margin: 0; min-width: 0; font-size: 14px; line-height: 22px; font-weight: 600; overflow-wrap: anywhere; }
.ar-groupMeta { flex: none; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 20px; white-space: nowrap; }
.ar-groupMeta--active { color: var(--dsw-alias-brand-primary); font-weight: 500; }

.ar-rows { list-style: none; margin: 0; padding: 4px 0; }
.ar-row { position: relative; display: flex; align-items: flex-start; gap: 10px; padding: 9px 16px 10px; }
.ar-row + .ar-row { border-top: 1px solid color-mix(in srgb, var(--dsw-alias-border-l1) 72%, transparent); }
.ar-branch {
  position: absolute;
  top: -1px;
  width: 9px;
  height: 22px;
  border-left: 1.5px solid var(--dsw-alias-border-l2);
  border-bottom: 1.5px solid var(--dsw-alias-border-l2);
  border-bottom-left-radius: 6px;
  opacity: .65;
  pointer-events: none;
}
.ar-dot { flex: none; width: 8px; height: 8px; margin-top: 7px; border-radius: 50%; background: var(--dsw-alias-state-idle-primary); }
.ar-dot--running {
  background: var(--dsw-alias-state-success-primary);
  box-shadow: 0 0 0 0 color-mix(in srgb, var(--dsw-alias-state-success-primary) 40%, transparent);
  animation: ar-pulse 2.2s ease-out infinite;
}
.ar-rowMain { flex: 1; min-width: 0; }
.ar-rowTop { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 7px; min-width: 0; }
.ar-role {
  flex: none;
  display: inline-flex;
  align-items: center;
  height: 20px;
  padding: 0 7px;
  border-radius: 6px;
  font-size: 11px;
  line-height: 20px;
  font-weight: 600;
  letter-spacing: .02em;
  white-space: nowrap;
}
.ar-role--root {
  color: var(--dsw-alias-brand-primary);
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent);
}
.ar-role--subagent {
  color: var(--dsw-alias-label-secondary);
  background: var(--dsw-alias-bg-layer-2);
  border: 1px solid var(--dsw-alias-border-l1);
}
.ar-name {
  min-width: 0;
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
  line-height: 20px;
  font-weight: 600;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  letter-spacing: -.01em;
  overflow-wrap: anywhere;
}
.ar-label { min-width: 0; color: var(--dsw-alias-label-secondary); font-size: 13px; line-height: 20px; overflow-wrap: anywhere; }
.ar-time {
  flex: none;
  margin-left: auto;
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 20px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.ar-activity { display: flex; align-items: flex-start; gap: 8px; min-width: 0; margin-top: 3px; color: var(--dsw-alias-label-secondary); font-size: 13px; line-height: 20px; }
.ar-activity--approval .ar-spin {
  border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 25%, transparent);
  border-top-color: var(--dsw-alias-state-warn-primary);
}
.ar-spin {
  flex: none;
  width: 12px;
  height: 12px;
  margin-top: 4px;
  border-radius: 50%;
  border: 1.6px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 26%, transparent);
  border-top-color: var(--dsw-alias-brand-primary);
  animation: ar-spin 900ms linear infinite;
}
.ar-actMain { flex: 1; min-width: 0; }
.ar-actLine { display: flex; flex-wrap: wrap; align-items: baseline; column-gap: 6px; min-width: 0; }
.ar-actVerb { color: var(--dsw-alias-label-primary); font-weight: 500; overflow-wrap: anywhere; }
.ar-sep { flex: none; color: var(--dsw-alias-label-secondary); opacity: .5; }
.ar-actDetail { min-width: 0; color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere; }
.ar-parallel { flex: none; color: var(--dsw-alias-label-secondary); font-size: 12px; white-space: nowrap; }
.ar-live {
  margin-top: 4px;
  padding: 4px 9px;
  max-width: 100%;
  border-left: 2px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 58%, transparent);
  border-radius: 0 6px 6px 0;
  background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 72%, transparent);
  color: var(--dsw-alias-label-secondary);
  font-size: 12.5px;
  line-height: 19px;
  overflow-wrap: anywhere;
}
.ar-actIdle { color: var(--dsw-alias-label-secondary); }

.ar-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 7px;
  padding: 44px 24px 46px;
  text-align: center;
  border-radius: 16px;
  border: 1px dashed var(--dsw-alias-border-l2);
  background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 78%, transparent);
}
.ar-emptyMark {
  width: 62px;
  height: 62px;
  margin-bottom: 4px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  border: 1px solid var(--dsw-alias-border-l1);
  background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 68%, transparent);
  color: var(--dsw-alias-label-secondary);
}
.ar-emptyTitle { margin: 0; font-size: 15px; line-height: 23px; font-weight: 600; }
.ar-emptyHint { margin: 0; max-width: 430px; color: var(--dsw-alias-label-secondary); font-size: 13px; line-height: 20px; }

.ar-loading {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 42px 24px;
  text-align: center;
  border: 1px dashed var(--dsw-alias-border-l2);
  border-radius: 14px;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-secondary);
  font-size: 13px;
  line-height: 20px;
}
.ar-loadingHint { color: var(--dsw-alias-label-secondary); font-size: 12px; }

.ar-footer {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin-top: 18px;
  padding-top: 12px;
  border-top: 1px solid var(--dsw-alias-border-l1);
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 19px;
}

@keyframes ar-spin { to { transform: rotate(360deg); } }
@keyframes ar-pulse {
  0% { box-shadow: 0 0 0 0 color-mix(in srgb, var(--dsw-alias-state-success-primary) 45%, transparent); }
  70% { box-shadow: 0 0 0 5px transparent; }
  100% { box-shadow: 0 0 0 0 transparent; }
}
@media (prefers-reduced-motion: reduce) {
  .ar-spin, .ar-dot--running, .ar-conn--live .ar-connDot { animation: none; }
}
`

    let store = null
    let translate = null

    function createRadarStore() {
      let state = { phase: 'connecting', snapshot: null, updatedAt: 0, error: null }
      const listeners = new Set()
      let source = null
      let retryTimer = null
      let watchdogTimer = null
      let retryDelay = 1000
      let stopped = true
      // The Host sends a fresh snapshot on a 15s heartbeat. Three missed
      // heartbeats mean the stream is stalled even if no socket error fired.
      const WATCHDOG_MS = 46000

      function update(patch) {
        state = { ...state, ...patch }
        for (const listener of [...listeners]) {
          try { listener() } catch { /* a bad subscriber must not stop the stream */ }
        }
      }
      function closeSource() {
        if (!source) return
        try { source.close() } catch { /* already closed */ }
        source = null
      }
      function clearWatchdog() {
        if (!watchdogTimer) return
        clearTimeout(watchdogTimer)
        watchdogTimer = null
      }
      function armWatchdog() {
        clearWatchdog()
        if (stopped) return
        watchdogTimer = setTimeout(() => {
          watchdogTimer = null
          if (stopped) return
          update({ phase: state.snapshot ? 'reconnecting' : 'unavailable', error: 'stalled' })
          closeSource()
          scheduleRetry()
        }, WATCHDOG_MS)
      }
      function scheduleRetry() {
        if (stopped || retryTimer) return
        const delay = retryDelay
        retryDelay = Math.min(Math.round(retryDelay * 1.7), 8000)
        retryTimer = setTimeout(() => { retryTimer = null; connect() }, delay)
      }
      function connect() {
        if (stopped || source) return
        if (typeof EventSource === 'undefined') {
          update({ phase: 'unavailable', error: 'EventSource unavailable' })
          return
        }
        let es
        try {
          es = new EventSource(STREAM_URL)
        } catch (error) {
          update({ phase: state.snapshot ? 'reconnecting' : 'unavailable', error: String(error) })
          scheduleRetry()
          return
        }
        source = es
        es.onopen = () => {
          retryDelay = 1000
        }
        es.addEventListener('snapshot', event => {
          try {
            const snapshot = JSON.parse(event.data)
            retryDelay = 1000
            update({ phase: 'live', snapshot, updatedAt: Date.now(), error: null })
            armWatchdog()
          } catch {
            // Ignore a malformed frame; the next snapshot replaces it.
          }
        })
        es.addEventListener('radar-error', event => {
          let message = 'Host snapshot error'
          try { message = JSON.parse(event.data).message || message } catch { /* keep generic */ }
          update({ phase: state.snapshot ? 'reconnecting' : 'unavailable', error: message })
        })
        es.onerror = () => {
          if (stopped || source !== es) return
          update({ phase: state.snapshot ? 'reconnecting' : 'unavailable', error: 'connection' })
          // HTTP failures (including admission failures) close the EventSource
          // instead of reconnecting natively, so own the retry loop for them.
          if (es.readyState === 2) {
            es.close()
            source = null
            clearWatchdog()
            scheduleRetry()
          }
        }
      }

      return {
        start() {
          if (!stopped) return
          stopped = false
          connect()
          armWatchdog()
        },
        stop() {
          stopped = true
          clearWatchdog()
          closeSource()
          if (retryTimer) { clearTimeout(retryTimer); retryTimer = null }
          listeners.clear()
        },
        subscribe(listener) {
          listeners.add(listener)
          return () => { listeners.delete(listener) }
        },
        getState() { return state },
        retry() {
          if (stopped) return
          retryDelay = 1000
          if (retryTimer) { clearTimeout(retryTimer); retryTimer = null }
          clearWatchdog()
          closeSource()
          connect()
        },
      }
    }

    function formatTime(timestamp) {
      try {
        return new Date(timestamp).toLocaleTimeString([], {
          hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit',
        })
      } catch { return '' }
    }

    function formatDuration(ms) {
      const total = Math.max(0, Math.floor((Number(ms) || 0) / 1000))
      const hours = Math.floor(total / 3600)
      const minutes = Math.floor((total % 3600) / 60)
      const seconds = total % 60
      const two = value => String(value).padStart(2, '0')
      return hours > 0 ? `${hours}:${two(minutes)}:${two(seconds)}` : `${two(minutes)}:${two(seconds)}`
    }

    function toolLabel(t, name) {
      const key = VERB_KEYS[name]
      return key ? t(`verb.${key}`) : (name || 'tool')
    }

    function toolLine(t, tool) {
      const name = (tool && tool.name) || 'tool'
      return VERB_KEYS[name]
        ? t('toolWorking', { tool: toolLabel(t, name) })
        : t('toolGeneric', { tool: name })
    }

    function useNow() {
      const [now, setNow] = React.useState(() => Date.now())
      React.useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), 1000)
        return () => clearInterval(timer)
      }, [])
      return now
    }

    function glyphProps(extra) {
      return Object.assign({ width: 20, height: 20, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': 'true', focusable: 'false', style: { display: 'block' } }, extra || {})
    }

    function RadarGlyph({ size = 20 }) {
      return h('svg', glyphProps({ width: size, height: size }),
        h('path', { d: 'M12 3.25a8.75 8.75 0 1 1-8.48 6.56', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round' }),
        h('path', { d: 'M12 7.2a4.8 4.8 0 1 1-4.27 2.6', stroke: 'currentColor', strokeWidth: 1.55, strokeLinecap: 'round', opacity: .55 }),
        h('path', { d: 'M12 12l5.55-4.55', stroke: 'currentColor', strokeWidth: 1.55, strokeLinecap: 'round', opacity: .8 }),
        h('circle', { cx: 12, cy: 12, r: 2.05, fill: 'currentColor' }),
        h('circle', { cx: 17.7, cy: 7.35, r: 1.55, fill: 'currentColor' }),
      )
    }

    function WarnGlyph() {
      return h('svg', glyphProps({ width: 16, height: 16 }),
        h('path', { d: 'M12 8.3v4.6', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' }),
        h('circle', { cx: 12, cy: 16.2, r: 1.05, fill: 'currentColor' }),
        h('path', { d: 'M10.2 4.8 2.9 17.2a1.1 1.1 0 0 0 .95 1.65h16.3a1.1 1.1 0 0 0 .95-1.65L13.8 4.8a2.08 2.08 0 0 0-3.6 0Z', stroke: 'currentColor', strokeWidth: 1.55, strokeLinejoin: 'round' }),
      )
    }

    function RadarIcon({ size = 20 }) {
      return h(RadarGlyph, { size })
    }

    function RadarTrailing({ size, wide, active, t }) {
      // Subscribe to a primitive so streaming output frames do not re-render
      // the sidebar row unless the running count itself changes.
      const running = React.useSyncExternalStore(store.subscribe, () => {
        const snapshot = store.getState().snapshot
        return snapshot && snapshot.counts ? snapshot.counts.running : -1
      })
      if (running < 0) return null
      const label = (t || translate)('liveCountA11y', { count: running })
      return h('span', {
        'aria-label': label,
        title: label,
        style: {
          display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '12px',
          lineHeight: '18px', fontWeight: 600, fontVariantNumeric: 'tabular-nums',
          color: 'var(--dsw-alias-label-secondary)', whiteSpace: 'nowrap',
        },
      },
        h('span', {
          'aria-hidden': 'true',
          style: {
            width: '6px', height: '6px', flex: 'none', borderRadius: '50%',
            background: running > 0 ? 'var(--dsw-alias-state-success-primary)' : 'var(--dsw-alias-state-idle-primary)',
          },
        }),
        h('span', null, String(running)),
      )
    }

    function Activity({ agent, t }) {
      if (agent.status === 'idle') {
        return h('div', { className: 'ar-activity' },
          h('div', { className: 'ar-actMain' }, h('div', { className: 'ar-actIdle' }, t('idle'))),
        )
      }
      if (agent.phase === 'approval') {
        const approvals = Array.isArray(agent.approvals) ? agent.approvals : []
        const first = approvals[0]
        const rest = Math.max(0, approvals.length - 1)
        return h('div', { className: 'ar-activity ar-activity--approval' },
          h('span', { className: 'ar-spin', 'aria-hidden': 'true' }),
          h('div', { className: 'ar-actMain' },
            h('div', { className: 'ar-actLine' },
              h('span', { className: 'ar-actVerb' }, t('awaitingApproval', { tool: toolLabel(t, (first && first.toolName) || 'tool') }), h('span', { className: 'ar-sr' }, ', ')),
              rest > 0 ? h('span', { className: 'ar-parallel' }, t('parallelMore', { count: rest })) : null,
            ),
            first && first.reason ? h('div', { className: 'ar-live' }, first.reason) : null,
          ),
        )
      }
      const tools = Array.isArray(agent.tools) ? agent.tools : []
      if ((agent.phase === 'tool' || agent.phase === 'preparing') && tools.length > 0) {
        const primary = tools[0]
        const totalTools = typeof agent.toolsTotal === 'number' ? agent.toolsTotal : tools.length
        return h('div', { className: 'ar-activity' },
          h('span', { className: 'ar-spin', 'aria-hidden': 'true' }),
          h('div', { className: 'ar-actMain' },
            h('div', { className: 'ar-actLine' },
              h('span', { className: 'ar-actVerb' }, toolLine(t, primary)),
              primary.summary ? h('span', { className: 'ar-sep' }, '·') : null,
              primary.summary ? h('span', { className: 'ar-actDetail' }, primary.summary) : null,
              totalTools > 1 ? h('span', { className: 'ar-parallel' }, t('parallelMore', { count: totalTools - 1 })) : null,
            ),
          ),
        )
      }
      if (agent.phase === 'writing') {
        return h('div', { className: 'ar-activity' },
          h('span', { className: 'ar-spin', 'aria-hidden': 'true' }),
          h('div', { className: 'ar-actMain' },
            h('div', { className: 'ar-actLine' }, h('span', { className: 'ar-actVerb' }, t('writing'), h('span', { className: 'ar-sr' }, ', '))),
            agent.liveText ? h('div', { className: 'ar-live' }, agent.liveText) : null,
          ),
        )
      }
      return h('div', { className: 'ar-activity' },
        h('span', { className: 'ar-spin', 'aria-hidden': 'true' }),
        h('div', { className: 'ar-actMain' }, h('div', { className: 'ar-actLine' }, h('span', { className: 'ar-actVerb' }, t('thinking')))),
      )
    }

    function AgentRow({ agent, t, now }) {
      const isSub = agent.role === 'subagent'
      const depth = Math.max(1, Math.min(Number(agent.depth) || 1, 6))
      const style = isSub ? { paddingLeft: `${16 + depth * 24}px` } : undefined
      const elapsed = agent.status === 'running' && typeof agent.since === 'number'
        ? Math.max(0, now - agent.since) : null
      const elapsedText = elapsed == null ? '' : t('elapsedShort', { time: formatDuration(elapsed) })
      return h('li', { className: 'ar-row' + (isSub ? ' ar-row--sub' : ''), style },
        isSub ? h('span', { className: 'ar-branch', 'aria-hidden': 'true', style: { left: `${16 + (depth - 1) * 24 + 8}px` } }) : null,
        h('span', { className: 'ar-dot ar-dot--' + (agent.status === 'running' ? 'running' : 'idle'), 'aria-hidden': 'true' }),
        h('div', { className: 'ar-rowMain' },
          h('div', { className: 'ar-rowTop' },
            h('span', { className: 'ar-role ar-role--' + (isSub ? 'subagent' : 'root') }, t(isSub ? 'subRole' : 'rootRole'), h('span', { className: 'ar-sr' }, ', ')),
            h('span', { className: 'ar-name' }, isSub ? (agent.path || agent.name || t('subFallback')) : 'lead', h('span', { className: 'ar-sr' }, ', ')),
            isSub && agent.label ? h('span', { className: 'ar-label' }, agent.label, h('span', { className: 'ar-sr' }, ', ')) : null,
            elapsedText ? h('span', { className: 'ar-time', title: t('elapsedTitle', { time: formatDuration(elapsed) }) }, elapsedText, h('span', { className: 'ar-sr' }, ', ')) : null,
          ),
          h(Activity, { agent, t }),
        ),
      )
    }

    function GroupCard({ group, t, now }) {
      const running = group.agents.filter(agent => agent.status === 'running').length
      return h('article', { className: 'ar-group' },
        h('header', { className: 'ar-groupHead' },
          h('div', { className: 'ar-groupTitleWrap' },
            h('span', { className: 'ar-groupMark', 'aria-hidden': 'true' }),
            h('h3', { className: 'ar-groupTitle' }, group.title || t('untitled')),
          ),
          h('span', { className: 'ar-groupMeta' + (running > 0 ? ' ar-groupMeta--active' : '') },
            running > 0 ? t('groupRunning', { count: running }) : t('groupIdle')),
        ),
        h('ul', { className: 'ar-rows' },
          group.agents.map(agent => h(AgentRow, { key: agent.id, agent, t, now })),
        ),
      )
    }

    function StatCard({ value, label, tone }) {
      return h('div', { className: 'ar-stat' + (tone ? ' ar-stat--' + tone : '') },
        h('div', { className: 'ar-statValue' }, String(value)),
        h('div', { className: 'ar-statLabel' }, label),
      )
    }

    function EmptyState({ title, hint, icon }) {
      return h('div', { className: 'ar-empty' },
        h('span', { className: 'ar-emptyMark' }, h(RadarGlyph, { size: icon })),
        h('p', { className: 'ar-emptyTitle' }, title),
        h('p', { className: 'ar-emptyHint' }, hint),
      )
    }

    function RadarPage({ t }) {
      const state = React.useSyncExternalStore(store.subscribe, store.getState)
      const now = useNow()
      const [showIdle, setShowIdle] = React.useState(false)
      const snapshot = state.snapshot
      const counts = snapshot && snapshot.counts ? snapshot.counts : null
      const groups = snapshot && Array.isArray(snapshot.groups) ? snapshot.groups : []
      const activeGroups = groups.filter(group => group.agents.some(agent => agent.status === 'running'))
      const visibleGroups = showIdle ? groups : activeGroups
      const phase = state.phase
      const connectionText = phase === 'live' ? t('live')
        : phase === 'connecting' ? t('connecting')
          : phase === 'reconnecting' ? t('reconnecting') : t('unavailable')
      const updatedTime = snapshot && typeof snapshot.now === 'number'
        ? formatTime(snapshot.now) : (state.updatedAt ? formatTime(state.updatedAt) : '')
      const stale = Boolean(snapshot) && phase !== 'live'
      return h(React.Fragment, null,
        h('style', { key: 'ar-style' }, CSS),
        h('div', { className: 'ar-page' },
          h('div', { className: 'ar-content' },
            h('header', { className: 'ar-header' },
              h('div', { className: 'ar-brand' },
                h('span', { className: 'ar-brandMark' }, h(RadarGlyph, { size: 22 })),
                h('div', null,
                  h('h1', { className: 'ar-title' }, t('title')),
                  h('p', { className: 'ar-subtitle' }, t('subtitle')),
                ),
              ),
              h('div', { className: 'ar-conn ar-conn--' + phase },
                h('span', { className: 'ar-connDot', 'aria-hidden': 'true' }),
                // Only the connection phase is a live region; the timestamp
                // outside it changes every second and must not be re-announced.
                h('span', { role: 'status' }, connectionText),
                updatedTime ? h('span', { className: 'ar-connSep', 'aria-hidden': 'true' }) : null,
                updatedTime ? h('span', { className: 'ar-updated' }, t('updatedAt', { time: updatedTime })) : null,
              ),
            ),

            stale ? h('div', { className: 'ar-banner' }, h(WarnGlyph), h('span', null, t('staleBanner'))) : null,

            counts ? h('section', { className: 'ar-stats', 'aria-label': t('statsLabel') },
              h(StatCard, { value: counts.running, label: t('statRunning'), tone: 'primary' }),
              h(StatCard, { value: counts.rootRunning, label: t('statRoots') }),
              h(StatCard, { value: counts.subRunning, label: t('statSubs') }),
              h(StatCard, { value: counts.idle, label: t('statIdle'), tone: 'idle' }),
            ) : null,

            h('div', { className: 'ar-toolbar' },
              h('div', null,
                h('h2', { style: { display: 'inline' } }, t('sectionTitle')),
                h('span', { className: 'ar-sectionHint' }, t('sectionHint')),
              ),
              counts && (counts.idle > 0 || showIdle) ? h('button', {
                type: 'button',
                className: 'ar-toggle',
                'aria-pressed': showIdle ? 'true' : 'false',
                onClick: () => setShowIdle(value => !value),
              }, showIdle ? t('hideIdle') : t('showIdle', { count: counts.idle })) : null,
            ),

            !snapshot
              ? h('div', { className: 'ar-loading' },
                phase !== 'connecting' && phase !== 'live' ? h(WarnGlyph) : h('span', { className: 'ar-spin', 'aria-hidden': 'true' }),
                h('span', null, phase === 'connecting' ? t('connecting') : t('unavailable')),
                phase !== 'connecting' && phase !== 'live' ? h('span', { className: 'ar-loadingHint' }, t('retrying')) : null,
              )
              : visibleGroups.length === 0
                ? (counts && counts.live === 0
                  ? h(EmptyState, { title: t('emptyAllTitle'), hint: t('emptyAllHint'), icon: 34 })
                  : h(EmptyState, { title: t('emptyTitle'), hint: t('emptyHint'), icon: 34 }))
                : h('div', { className: 'ar-groups' },
                  visibleGroups.map(group => h(GroupCard, { key: group.id, group, t, now })),
                ),

            h('footer', { className: 'ar-footer' }, h('span', { 'aria-hidden': 'true' }, '●'), h('span', null, t('footer'))),
          ),
        ),
      )
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        translate = ctx.locale.bind(NS)
        store = createRadarStore()
        ctx.effect(() => {
          const dispose = ctx.locale.register(NS, { zh: ZH, en: EN })
          return () => { if (typeof dispose === 'function') dispose() }
        }, 'agent-radar: locale dictionaries')
        ctx.effect(() => {
          store.start()
          return () => store.stop()
        }, 'agent-radar: live EventSource')
        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist', id: PANEL_ID, order: 5,
          locale: NS, label: () => translate('panel'),
        }, RadarIcon))
        ctx.slots.inject('sidebar.panellist.trailing', () => ctx.slots.register({
          name: 'sidebar.panellist.trailing', id: PANEL_ID, order: 0,
          locale: NS,
        }, RadarTrailing))
        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main', key: PANEL_ID, locale: NS,
        }, RadarPage))
      },
    }
  },
})
