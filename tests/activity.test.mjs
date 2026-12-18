import test from 'node:test'
import assert from 'node:assert/strict'

import {
  activeTools,
  applySessionEvent,
  applyStreamFrame,
  clipText,
  createActivity,
  isVisibleStreamChunk,
  phaseOf,
  summarizeTool,
  tailText,
} from '../activity.js'

const CWD = 'F:\\work\\project'

test('clipText collapses whitespace and bounds by code point', () => {
  assert.equal(clipText('  hello\n\tworld  '), 'hello world')
  assert.equal(clipText('😀😀😀😀', 3), '😀😀…')
})

test('tailText keeps the newest output with a leading ellipsis', () => {
  assert.equal(tailText('one   two\nthree'), 'one two three')
  assert.equal(tailText('abcdef', 4), '…def')
  assert.equal(tailText('0123456789', 5), '…6789')
})

test('summarizes file, shell, patch, task, and web tool arguments', () => {
  assert.equal(summarizeTool('read', JSON.stringify({ file_path: `${CWD}\\scripts\\ui.gd` }), CWD), 'ui.gd')
  assert.equal(summarizeTool('pwsh', JSON.stringify({ description: 'Run the tests', command: 'ls' }), CWD), 'Run the tests')
  assert.equal(summarizeTool('pwsh', JSON.stringify({ command: 'echo one\necho two' }), CWD), 'echo one')
  assert.equal(summarizeTool('apply_patch', JSON.stringify({ input: '*** Begin Patch\n*** Update File: a.gd\n*** Add File: b.gd\n*** End Patch' }), CWD), 'a.gd, b.gd')
  assert.equal(summarizeTool('team_task_create', JSON.stringify({ subject: 'Panel', description: 'Long details' }), CWD), 'Panel')
  assert.equal(summarizeTool('subagent', JSON.stringify({ description: 'Wire the UI', prompt: 'You are...' }), CWD), 'Wire the UI')
  assert.equal(summarizeTool('grep', JSON.stringify({ pattern: 'KEY_F' }), CWD), 'KEY_F')
  assert.equal(summarizeTool('web_fetch', JSON.stringify({ url: 'https://example.com/a' }), CWD), 'example.com/a')
})

test('falls back safely on malformed or unknown arguments', () => {
  assert.equal(summarizeTool('pwsh', '{not json', CWD), '{not json')
  assert.equal(summarizeTool('read', '   ', CWD), '')
  assert.equal(summarizeTool('mystery', JSON.stringify({ label: 'Short label', n: 2 }), CWD), 'Short label')
})

test('a committed assistant message announces its tool before tool/call', () => {
  const activity = createActivity()
  applySessionEvent(activity, { type: 'turn/start', time: 1000, data: { turn: 1 } })
  applySessionEvent(activity, { type: 'step/start', time: 1001, data: { turn: 1, step: 1 } })
  applySessionEvent(activity, {
    type: 'assistant/message', time: 1100,
    data: { message: { role: 'assistant', content: [
      { type: 'reasoning', text: 'private' },
      { type: 'text', text: 'Checking now.' },
      { type: 'tool-call', id: 'c1', name: 'read', arguments: JSON.stringify({ file_path: `${CWD}\\a.gd` }) },
    ] } },
  })
  assert.equal(phaseOf(activity, 'running'), 'preparing')
  assert.equal(activeTools(activity)[0].summary, 'a.gd')
  assert.equal(activity.lastAssistantText, 'Checking now.')

  applySessionEvent(activity, { type: 'tool/call', time: 1110, data: { callId: 'c1', name: 'read', arguments: JSON.stringify({ file_path: `${CWD}\\a.gd` }) } })
  assert.equal(phaseOf(activity, 'running'), 'tool')
  assert.equal(activeTools(activity)[0].name, 'read')

  applySessionEvent(activity, { type: 'tool/result', time: 1200, data: { message: { toolCallId: 'c1' } } })
  assert.equal(activity.pendingTools.size, 0)
  assert.equal(phaseOf(activity, 'running'), 'thinking')
})

test('parallel tools stay visible until their individual results arrive', () => {
  const activity = createActivity()
  applySessionEvent(activity, { type: 'turn/start', time: 1, data: { turn: 1 } })
  applySessionEvent(activity, { type: 'tool/call', time: 2, data: { callId: 'a', name: 'read', arguments: '{}' } })
  applySessionEvent(activity, { type: 'tool/call', time: 3, data: { callId: 'b', name: 'grep', arguments: '{"pattern":"x"}' } })
  assert.equal(activeTools(activity).length, 2)
  applySessionEvent(activity, { type: 'tool/result', time: 4, data: { message: { toolCallId: 'a' } } })
  assert.deepEqual(activeTools(activity).map(tool => tool.name), ['grep'])
})

test('streaming shows only visible text; reasoning flips no text state', () => {
  const activity = createActivity()
  applySessionEvent(activity, { type: 'turn/start', time: 1, data: { turn: 1 } })
  applyStreamFrame(activity, { type: 'start', turn: 1, step: 1 })
  applyStreamFrame(activity, { type: 'chunk', chunk: { type: 'reasoning-delta', text: 'secret chain' } })
  assert.equal(phaseOf(activity, 'running'), 'thinking')
  assert.equal(activity.liveText, '')
  applyStreamFrame(activity, { type: 'chunk', chunk: { type: 'text-delta', text: 'Visible answer' } })
  assert.equal(phaseOf(activity, 'running'), 'writing')
  assert.equal(activity.liveText, 'Visible answer')
  applyStreamFrame(activity, { type: 'end', outcome: { kind: 'committed' } })
  assert.equal(activity.liveText, '')
  assert.equal(isVisibleStreamChunk({ type: 'chunk', chunk: { type: 'usage' } }), false)
})

test('turn/end closes work and clears pending tools', () => {
  const activity = createActivity()
  applySessionEvent(activity, { type: 'turn/start', time: 1, data: { turn: 1 } })
  applySessionEvent(activity, { type: 'tool/call', time: 2, data: { callId: 'a', name: 'pwsh', arguments: '{"description":"x"}' } })
  assert.equal(phaseOf(activity, 'running'), 'tool')
  applySessionEvent(activity, { type: 'turn/end', time: 3, data: { turn: 1, reason: { kind: 'completed' } } })
  assert.equal(phaseOf(activity, 'idle'), 'idle')
  assert.equal(activity.openTurn, false)
  assert.equal(activity.pendingTools.size, 0)
})

test('a failed assistant attempt clears announced tools and live text', () => {
  const activity = createActivity()
  applySessionEvent(activity, { type: 'turn/start', time: 1, data: { turn: 1 } })
  applySessionEvent(activity, { type: 'step/start', time: 2, data: { turn: 1, step: 1 } })
  applySessionEvent(activity, { type: 'assistant/message', time: 3, data: { message: { content: [{ type: 'tool-call', id: 'c1', name: 'read', arguments: '{}' }] } } })
  assert.equal(activity.announcedTools.length, 1)
  applySessionEvent(activity, { type: 'assistant/attempt', time: 4, data: {} })
  assert.equal(activity.announcedTools.length, 0)
  assert.equal(activity.liveText, '')
  assert.equal(phaseOf(activity, 'running'), 'thinking')
})

test('a pending approval is surfaced ahead of the tool it guards', () => {
  const activity = createActivity()
  applySessionEvent(activity, { type: 'turn/start', time: 1, data: { turn: 1 } })
  applySessionEvent(activity, { type: 'tool/call', time: 2, data: { callId: 'c1', name: 'pwsh', arguments: '{"description":"Delete files"}' } })
  applySessionEvent(activity, { type: 'approval/asked', time: 3, data: { id: 'ask-1', toolName: 'pwsh', callId: 'c1', reason: 'Needs permission' } })
  assert.equal(phaseOf(activity, 'running'), 'approval')
  assert.equal(activity.approvals.size, 1)
  applySessionEvent(activity, { type: 'approval/decided', time: 4, data: { id: 'ask-1', outcome: 'allowed-once' } })
  assert.equal(activity.approvals.size, 0)
  assert.equal(phaseOf(activity, 'running'), 'tool')
})
