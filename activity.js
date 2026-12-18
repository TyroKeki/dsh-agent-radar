/**
 * Pure activity folding helpers for the Agent Radar Host plugin.
 *
 * The Session log is the source of truth. These functions only derive a
 * transient, in-memory "what is this agent doing now" view from durable
 * session events plus the live assistant-stream signal. They never write to a
 * Session and never inspect model reasoning: reasoning deltas only flip a
 * boolean so the UI can say "thinking" without exposing private thoughts.
 */

const MAX_TEXT = 200;

/**
 * Collapse whitespace and bound a display string.
 * @param {unknown} value raw text
 * @param {number} [max] maximum code points including the ellipsis
 * @returns {string} single-line display text
 */
export function clipText(value, max = MAX_TEXT) {
  if (typeof value !== 'string') return '';
  const collapsed = value.replace(/\s+/g, ' ').trim();
  if (!collapsed) return '';
  const chars = Array.from(collapsed);
  if (chars.length <= max) return collapsed;
  return `${chars.slice(0, Math.max(1, max - 1)).join('')}…`;
}

/** Return the first non-empty line, collapsed to display width. */
function firstLine(value, max = MAX_TEXT) {
  if (typeof value !== 'string') return '';
  const line = value.split(/\r?\n/).map(item => item.trim()).find(Boolean) ?? '';
  return clipText(line, max);
}

/** The final path component for either Windows or POSIX paths. */
function baseName(value) {
  const parts = String(value).replace(/\\/g, '/').split('/').filter(Boolean);
  return parts[parts.length - 1] ?? value;
}

/** Shorten a path inside the Agent's working directory for display. */
function relativeToCwd(cwd, candidate) {
  if (typeof candidate !== 'string' || !candidate.trim()) return '';
  if (typeof cwd !== 'string' || !cwd.trim()) return candidate.trim();
  const normalizedCandidate = candidate.replace(/\\/g, '/');
  const normalizedCwd = cwd.replace(/\\/g, '/').replace(/\/+$/u, '');
  const prefix = `${normalizedCwd.toLowerCase()}/`;
  if (normalizedCandidate.toLowerCase().startsWith(prefix)) {
    return normalizedCandidate.slice(prefix.length);
  }
  return candidate.trim();
}

/**
 * Keep the newest visible stream text while collapsing whitespace.
 * The leading ellipsis says older output is hidden, so generated text reads as
 * a moving snippet instead of jumping back to its first sentence.
 */
export function tailText(value, max = 220) {
  if (typeof value !== 'string') return '';
  const collapsed = value.replace(/\s+/g, ' ').trim();
  if (!collapsed) return '';
  const chars = Array.from(collapsed);
  if (chars.length <= max) return collapsed;
  return `…${chars.slice(-Math.max(1, max - 1)).join('')}`;
}

/** Extract file names named by an apply_patch envelope. */
function patchedFiles(patch) {
  const names = [];
  if (typeof patch !== 'string') return names;
  const matcher = /^\*\*\* (?:Add|Update|Delete) File: (.+)$/gm;
  let match;
  while ((match = matcher.exec(patch)) !== null) {
    const name = match[1].trim();
    if (name && !names.includes(name)) names.push(name);
  }
  return names;
}

/**
 * Produce a short, non-localized detail for a tool call. The Client combines
 * this detail with a localized tool verb; the Host keeps raw tool names so it
 * stays independent from the active UI locale.
 *
 * @param {string} name tool name
 * @param {unknown} rawArgs event.data.arguments (normally a JSON string)
 * @param {string} [cwd] Agent working directory for relative paths
 * @returns {string} bounded detail text, possibly empty
 */
export function summarizeTool(name, rawArgs, cwd) {
  const tool = typeof name === 'string' ? name : '';
  let args = rawArgs;
  let parsed = false;

  if (typeof rawArgs === 'string') {
    const trimmed = rawArgs.trim();
    if (!trimmed) return '';
    try {
      args = JSON.parse(trimmed);
      parsed = args !== null && typeof args === 'object';
    } catch {
      args = undefined;
    }
  } else if (rawArgs !== null && typeof rawArgs === 'object') {
    parsed = true;
  }

  if (parsed && !Array.isArray(args)) {
    const stringField = (key) => {
      const value = args[key];
      return typeof value === 'string' ? value.trim() : '';
    };

    if (tool === 'apply_patch') {
      const patch = stringField('input') || (typeof rawArgs === 'string' ? rawArgs : '');
      const names = patchedFiles(patch).map(file => baseName(relativeToCwd(cwd, file)));
      if (names.length > 0) {
        const visible = names.slice(0, 2).join(', ');
        return clipText(names.length > 2 ? `${visible} +${names.length - 2}` : visible, 140);
      }
    }

    if (['read', 'write', 'edit', 'read_image', 'str_replace_editor'].includes(tool)) {
      const file = stringField('file_path') || stringField('path');
      if (file) return clipText(baseName(relativeToCwd(cwd, file)), 130);
    }

    if (['pwsh', 'bash', 'shell', 'terminal'].includes(tool)) {
      const description = stringField('description');
      if (description) return clipText(description, 160);
      const command = stringField('command') || stringField('cmd');
      if (command) return firstLine(command, 150);
    }

    if (tool === 'web_fetch') {
      const url = stringField('url');
      if (url) return clipText(url.replace(/^https?:\/\//u, ''), 140);
    }

    if (tool === 'web_search') {
      if (Array.isArray(args.queries)) {
        const first = args.queries.find(item => typeof item === 'string' && item.trim());
        if (first) return clipText(first, 130);
      }
      const query = stringField('query');
      if (query) return clipText(query, 130);
    }

    if (tool === 'team_task_create' || tool === 'team_task_update') {
      const subject = stringField('subject');
      if (subject) return clipText(subject, 140);
    }

    if (['grep', 'glob', 'search'].includes(tool)) {
      const pattern = stringField('pattern');
      if (pattern) return clipText(pattern, 130);
    }

    const preferred = [
      'description', 'subject', 'question', 'title', 'query', 'message', 'pattern',
      'file_path', 'path', 'url', 'name', 'command', 'prompt', 'objective', 'goal',
      'text', 'input',
    ];
    for (const key of preferred) {
      const value = stringField(key);
      if (value) return clipText(firstLine(value, 160), 160);
    }

    // Last resort for a small argument bag: show its first short scalar string.
    for (const value of Object.values(args)) {
      if (typeof value === 'string' && value.trim()) return clipText(firstLine(value, 120), 120);
    }
    return '';
  }

  if (typeof rawArgs === 'string') return clipText(firstLine(rawArgs, 140), 140);
  return '';
}

/**
 * Create the transient activity accumulator for one live Agent.
 * The Agent's own registry record and session projections are attached by the
 * Host plugin; this object only holds what the event fold contributes.
 */
export function createActivity() {
  return {
    openTurn: false,
    turn: null,
    step: null,
    openSince: null,
    stepSince: null,
    totalSteps: 0,
    pendingTools: new Map(),
    announcedTools: [],
    approvals: new Map(),
    liveText: '',
    liveThinking: false,
    streaming: false,
    lastAssistantText: '',
    lastTurnEndedAt: null,
    lastEventAt: null,
  };
}

/** Extract readable text and tool-call shapes from an assistant message. */
function readAssistantMessage(data) {
  const content = data?.message?.content ?? data?.content;
  const texts = [];
  const tools = [];
  if (Array.isArray(content)) {
    for (const block of content) {
      if (!block || typeof block !== 'object') continue;
      if (block.type === 'text' && typeof block.text === 'string') texts.push(block.text);
      if (block.type === 'tool-call' && typeof block.name === 'string') {
        tools.push({
          callId: typeof block.id === 'string' ? block.id : (typeof block.callId === 'string' ? block.callId : ''),
          name: block.name,
          arguments: typeof block.arguments === 'string' ? block.arguments : '',
        });
      }
    }
  } else if (typeof content === 'string') {
    texts.push(content);
  }
  return { text: texts.join('\n').trim(), tools };
}

/**
 * Fold one committed Session event into the transient activity accumulator.
 * Unknown event types and malformed payloads are ignored.
 *
 * @param {ReturnType<typeof createActivity>} activity mutable accumulator
 * @param {{type:string,time?:number,seq?:number,data?:any}} event SessionEvent
 * @param {string} [cwd] working directory for compact tool details
 */
export function applySessionEvent(activity, event, cwd) {
  if (!activity || !event || typeof event.type !== 'string') return;
  const data = event.data ?? {};
  const time = typeof event.time === 'number' ? event.time : Date.now();
  if (typeof time === 'number') activity.lastEventAt = time;

  switch (event.type) {
    case 'turn/start': {
      activity.openTurn = true;
      activity.turn = typeof data.turn === 'number' ? data.turn : null;
      activity.step = null;
      activity.openSince = time;
      activity.stepSince = null;
      activity.pendingTools.clear();
      activity.announcedTools = [];
      activity.approvals.clear();
      activity.liveText = '';
      activity.liveThinking = false;
      activity.streaming = false;
      break;
    }
    case 'step/start': {
      activity.step = typeof data.step === 'number' ? data.step : null;
      activity.stepSince = time;
      activity.totalSteps += 1;
      activity.announcedTools = [];
      activity.approvals.clear();
      activity.liveText = '';
      activity.liveThinking = false;
      activity.streaming = false;
      break;
    }
    case 'assistant/message': {
      const parsed = readAssistantMessage(data);
      activity.lastAssistantText = clipText(parsed.text, 300);
      activity.announcedTools = parsed.tools.map(tool => ({
        callId: tool.callId,
        name: tool.name,
        summary: summarizeTool(tool.name, tool.arguments, cwd),
        startedAt: activity.stepSince ?? time,
      }));
      activity.liveText = '';
      activity.liveThinking = false;
      activity.streaming = false;
      break;
    }
    case 'tool/call': {
      const name = typeof data.name === 'string' ? data.name : 'tool';
      const callId = typeof data.callId === 'string' ? data.callId : `${name}:${time}`;
      activity.pendingTools.set(callId, {
        callId,
        name,
        summary: summarizeTool(name, data.arguments, cwd),
        startedAt: time,
      });
      activity.announcedTools = activity.announcedTools.filter(tool => tool.callId !== callId);
      break;
    }
    case 'assistant/attempt': {
      // A failed or retried attempt committed without a usable assistant message.
      // Drop tentative tool announcements and live text from that attempt.
      activity.announcedTools = [];
      activity.liveText = '';
      activity.liveThinking = false;
      activity.streaming = false;
      break;
    }
    case 'tool/result': {
      const callId = data?.message?.toolCallId ?? data?.message?.source?.callId ?? data?.callId;
      if (typeof callId === 'string') activity.pendingTools.delete(callId);
      break;
    }
    case 'approval/asked': {
      const id = typeof data.id === 'string' ? data.id : `approval:${time}`;
      activity.approvals.set(id, {
        id,
        toolName: typeof data.toolName === 'string' ? data.toolName : 'tool',
        reason: typeof data.reason === 'string' ? clipText(data.reason, 180) : '',
        callId: typeof data.callId === 'string' ? data.callId : '',
        askedAt: time,
      });
      break;
    }
    case 'approval/decided': {
      if (typeof data.id === 'string') activity.approvals.delete(data.id);
      break;
    }
    case 'step/end': {
      activity.announcedTools = [];
      activity.approvals.clear();
      activity.liveText = '';
      activity.liveThinking = false;
      activity.streaming = false;
      break;
    }
    case 'turn/end': {
      activity.openTurn = false;
      activity.openSince = null;
      activity.step = null;
      activity.stepSince = null;
      activity.pendingTools.clear();
      activity.announcedTools = [];
      activity.approvals.clear();
      activity.liveText = '';
      activity.liveThinking = false;
      activity.streaming = false;
      activity.lastTurnEndedAt = time;
      break;
    }
    default:
      break;
  }
}

/**
 * Fold one process-local, uncommitted assistant stream frame. Only visible
 * text is retained; reasoning text is deliberately discarded.
 */
export function applyStreamFrame(activity, frame) {
  if (!activity || !frame || typeof frame !== 'object') return;
  if (frame.type === 'start') {
    activity.streaming = true;
    activity.liveText = '';
    activity.liveThinking = false;
    activity.step = typeof frame.step === 'number' ? frame.step : activity.step;
    activity.turn = typeof frame.turn === 'number' ? frame.turn : activity.turn;
    return;
  }
  if (frame.type === 'end') {
    activity.streaming = false;
    activity.liveThinking = false;
    activity.liveText = '';
    return;
  }
  if (frame.type !== 'chunk' || !frame.chunk || typeof frame.chunk !== 'object') return;
  const chunk = frame.chunk;
  if (chunk.type === 'text-delta' && typeof chunk.text === 'string') {
    activity.liveText = `${activity.liveText}${chunk.text}`.slice(-600);
  } else if (chunk.type === 'reasoning-delta') {
    activity.liveThinking = true;
  }
}

/** Does this assistant-stream chunk change something the UI displays? */
export function isVisibleStreamChunk(frame) {
  if (!frame || typeof frame !== 'object') return false;
  if (frame.type === 'start' || frame.type === 'end') return true;
  const chunk = frame.chunk;
  return frame.type === 'chunk' && Boolean(chunk) &&
    (chunk.type === 'text-delta' || chunk.type === 'reasoning-delta');
}

/**
 * Decide which high-level phase describes the Agent now.
 * @param {ReturnType<typeof createActivity>} activity accumulated activity
 * @param {'running'|'idle'} status live Agent.status
 */
export function phaseOf(activity, status) {
  if (status !== 'running') return 'idle';
  if (activity.approvals && activity.approvals.size > 0) return 'approval';
  if (activity.pendingTools.size > 0) return 'tool';
  if (activity.announcedTools.length > 0) return 'preparing';
  const visible = activity.liveText.trim();
  if (visible) return 'writing';
  return 'thinking';
}

/** The currently active tool list the UI should display. */
export function activeTools(activity) {
  if (activity.pendingTools.size > 0) return [...activity.pendingTools.values()];
  return activity.announcedTools;
}
