import test from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'

import { apply, STREAM_PATH } from '../index.js'

class FakeResponse extends EventEmitter {
  constructor() {
    super()
    this.statusCode = 200
    this.headers = null
    this.writes = []
    this.writableEnded = false
    this.destroyed = false
    this.ended = false
  }
  writeHead(status, headers) { this.statusCode = status; this.headers = headers }
  write(chunk) { this.writes.push(String(chunk)); return true }
  end() { this.writableEnded = true; this.ended = true; this.emit('close') }
}

function createHarness({ agents = [], projections = [] } = {}) {
  const listeners = new Map()
  const effects = []
  const registry = new Map(agents)
  const projectionValues = new Map(projections)
  let route = null
  const ctx = {
    agents: {
      list: () => [...registry.values()],
      get: id => registry.get(id),
    },
    sessionProjections: {
      getProjections(session, keys) { return { values: projectionValues.get(session.id) ?? {} } },
    },
    on(event, callback) {
      if (!listeners.has(event)) listeners.set(event, [])
      listeners.get(event).push(callback)
      return () => {
        const list = listeners.get(event) ?? []
        const at = list.indexOf(callback)
        if (at >= 0) list.splice(at, 1)
      }
    },
    effect(callback) { effects.push(callback()) },
    webServer: {
      register(value) { route = value; return () => { if (route === value) route = null } },
    },
  }
  apply(ctx)
  return {
    ctx, registry, projectionValues, effects,
    get route() { return route },
    emit(event, ...args) { for (const callback of listeners.get(event) ?? []) callback(...args) },
    close() { for (const dispose of effects) if (typeof dispose === 'function') dispose() },
  }
}

function parseSnapshots(res) {
  const snapshots = []
  for (const chunk of res.writes) {
    for (const match of chunk.matchAll(/event: snapshot\ndata: (.*)\n\n/gu)) snapshots.push(JSON.parse(match[1]))
  }
  return snapshots
}

function openStream(harness) {
  const req = new EventEmitter()
  req.method = 'GET'
  const res = new FakeResponse()
  harness.route.handler(req, res)
  return res
}

const tick = (ms = 180) => new Promise(resolve => setTimeout(resolve, ms))

test('Host builds the session/subagent tree and streams live snapshots', async () => {
  const now = Date.now()
  const rootEvents = [
    { type: 'turn/start', time: now - 5000, data: { turn: 1 } },
    { type: 'step/start', time: now - 4900, data: { turn: 1, step: 1 } },
    { type: 'tool/call', time: now - 3000, data: { callId: 'call-1', name: 'read', arguments: JSON.stringify({ file_path: 'F:\\work\\demo.gd' }) } },
  ]
  const rootSession = { id: 'root-1', header: { createdAt: now - 10000, cwd: 'F:\\work' }, snapshotEvents: () => rootEvents }
  const rootAgent = { id: 'root-1', status: 'running', session: rootSession }

  const childSession = {
    id: 'child-1',
    header: { createdAt: now - 4000, cwd: 'F:\\work', origin: 'subagent', parentSession: 'root-1' },
    snapshotEvents: () => [
      { type: 'turn/start', time: now - 3900, data: { turn: 1 } },
      { type: 'step/start', time: now - 3800, data: { turn: 1, step: 1 } },
      { type: 'assistant/message', time: now - 3500, data: { message: { content: [{ type: 'reasoning', text: 'hidden' }] } } },
    ],
  }
  const childAgent = { id: 'child-1', status: 'running', session: childSession }

  const idleSession = { id: 'session-idle', header: { createdAt: now - 20000, cwd: 'F:\\work' }, snapshotEvents: () => [] }
  const idleAgent = { id: 'session-idle', status: 'idle', session: idleSession }

  const harness = createHarness({
    agents: [[rootAgent.id, rootAgent], [childAgent.id, childAgent], [idleAgent.id, idleAgent]],
    projections: [
      ['root-1', {
        title: '演示任务',
        subagentCatalog: [{ id: 'child-1', name: 'helper', label: '帮忙测试', mode: 'continuable' }],
      }],
      ['child-1', { title: '', subagent: { mode: 'continuable', label: '帮忙测试' } }],
      ['session-idle', { title: '空闲的会话' }],
    ],
  })
  try {
    assert.ok(harness.route, 'route registered')
    assert.equal(harness.route.kind, 'exact')
    assert.equal(harness.route.path, STREAM_PATH)

    const res = openStream(harness)
    assert.equal(res.statusCode, 200)
    assert.equal(res.headers['Content-Type'], 'text/event-stream; charset=utf-8')
    assert.match(res.writes[0], /^retry: 1500/)
    const first = parseSnapshots(res).at(-1)
    assert.equal(first.v, 1)
    assert.deepEqual(first.counts, { running: 2, rootRunning: 1, subRunning: 1, idle: 1, live: 3 })
    assert.equal(first.groups.length, 2)
    const group = first.groups.find(item => item.id === 'root-1')
    assert.equal(group.title, '演示任务')
    assert.equal(group.running, 2)
    assert.deepEqual(group.agents.map(agent => [agent.role, agent.depth, agent.name, agent.label]), [
      ['root', 0, 'lead', ''],
      ['subagent', 1, 'helper', '帮忙测试'],
    ])
    assert.equal(group.agents[0].phase, 'tool')
    assert.deepEqual(group.agents[0].tools, [{ name: 'read', summary: 'demo.gd', startedAt: now - 3000 }])
    assert.ok(group.agents[0].since <= now - 5000)
    assert.equal(group.agents[1].phase, 'thinking')
    assert.equal(first.groups.find(item => item.id === 'session-idle').running, 0)

    // Approval is surfaced ahead of the pending tool it guards.
    harness.emit('session/event', rootSession, { type: 'approval/asked', time: Date.now(), data: { id: 'ask-1', toolName: 'read', callId: 'call-1', reason: 'Confirm this read' } })
    await tick()
    let approvalSnap = parseSnapshots(res).at(-1)
    let rootView = approvalSnap.groups.find(item => item.id === 'root-1').agents[0]
    assert.equal(rootView.phase, 'approval')
    assert.equal(rootView.approvals[0].toolName, 'read')
    assert.equal(rootView.approvals[0].reason, 'Confirm this read')
    harness.emit('session/event', rootSession, { type: 'approval/decided', time: Date.now(), data: { id: 'ask-1', outcome: 'allowed-once' } })
    await tick()
    rootView = parseSnapshots(res).at(-1).groups.find(item => item.id === 'root-1').agents[0]
    assert.equal(rootView.phase, 'tool')
    assert.deepEqual(rootView.approvals, [])

    // A visible text chunk switches the child phase to writing without exposing reasoning.
    harness.emit('agent/assistant-stream', { agent: childAgent, frame: { type: 'start', turn: 1, step: 2, attemptId: 'a1', revision: 1 } })
    harness.emit('agent/assistant-stream', { agent: childAgent, frame: { type: 'chunk', chunk: { type: 'reasoning-delta', text: 'SECRET-REASONING' } } })
    harness.emit('agent/assistant-stream', { agent: childAgent, frame: { type: 'chunk', chunk: { type: 'text-delta', text: 'hello world' } } })
    await tick()
    let snap = parseSnapshots(res).at(-1)
    let child = snap.groups.find(item => item.id === 'root-1').agents[1]
    assert.equal(child.phase, 'writing')
    assert.equal(child.liveText, 'hello world')
    assert.equal(JSON.stringify(snap).includes('SECRET-REASONING'), false)

    // A committed turn end plus idle status clears the running count.
    childAgent.status = 'idle'
    harness.emit('session/event', childSession, { type: 'turn/end', time: Date.now(), data: { turn: 1, reason: { kind: 'completed' } } })
    harness.emit('agent/status', { agent: childAgent, status: 'idle' })
    harness.emit('agent/disposed', { agent: idleAgent })
    await tick()
    snap = parseSnapshots(res).at(-1)
    assert.deepEqual(snap.counts, { running: 1, rootRunning: 1, subRunning: 0, idle: 1, live: 2 })
    assert.equal(snap.groups.length, 1)
    assert.equal(snap.groups[0].id, 'root-1')
    assert.equal(snap.groups[0].agents[1].status, 'idle')

    // Closing the response removes the subscriber; cleanup ends the route.
    res.emit('close')
    harness.close()
    assert.equal(harness.route, null)
  } finally {
    harness.close()
  }
})

test('Host seeds already-running agents at activation from their session log', () => {
  const now = Date.now()
  const events = [
    { type: 'turn/start', time: now - 2000, data: { turn: 1 } },
    { type: 'step/start', time: now - 1900, data: { turn: 1, step: 1 } },
    { type: 'assistant/message', time: now - 1800, data: { message: { content: [{ type: 'tool-call', id: 'c9', name: 'pwsh', arguments: JSON.stringify({ description: 'Run unit tests' }) }] } } },
  ]
  const session = { id: 'session-seed', header: { createdAt: now - 5000, cwd: 'F:\\work' }, snapshotEvents: () => events }
  const agent = { id: 'session-seed', status: 'running', session }
  const harness = createHarness({
    agents: [[agent.id, agent]],
    projections: [['session-seed', { title: 'Seeded session' }]],
  })
  try {
    const res = openStream(harness)
    const snapshot = parseSnapshots(res)[0]
    assert.deepEqual(snapshot.counts, { running: 1, rootRunning: 1, subRunning: 0, idle: 0, live: 1 })
    const view = snapshot.groups[0].agents[0]
    assert.equal(view.phase, 'preparing')
    assert.equal(view.tools[0].name, 'pwsh')
    assert.equal(view.tools[0].summary, 'Run unit tests')
    assert.ok(view.since <= now - 1900)
  } finally {
    harness.close()
  }
})
