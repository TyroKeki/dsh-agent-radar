/**
 * Agent Radar Host half.
 *
 * Reads only process-local live state: ctx.agents (the real Agent registry,
 * which includes in-process subagents), committed Session events, transient
 * assistant text deltas, and existing Session projections. It exposes one
 * authenticated Server-Sent Events route for its own Client half.
 */

import {
  activeTools,
  applySessionEvent,
  applyStreamFrame,
  clipText,
  createActivity,
  isVisibleStreamChunk,
  phaseOf,
  tailText,
} from './activity.js'

export const name = 'agent-radar'
export const inject = ['agents', 'sessionProjections', 'webServer']

/** Exact same-origin route consumed by the Client half's EventSource. */
export const STREAM_PATH = '/agent-radar/stream'

const PROJECTION_KEYS = ['title', 'subagent', 'subagentCatalog']
const FLUSH_DELAY_MS = 120
const HEARTBEAT_MS = 15000
const MAX_TOOLS = 8

/**
 * Mount the live registry fold and its stream endpoint.
 * All resources are owned by this plugin's Cordis effect and withdrawn on
 * unload or profile recomposition.
 */
export function apply(ctx) {
  /** @type {Map<string, any>} */
  const records = new Map()
  /** @type {Set<import('node:http').ServerResponse>} */
  const clients = new Set()
  let flushTimer = null
  let disposed = false

  function readProjection(rec) {
    try {
      const snapshot = ctx.sessionProjections.getProjections(rec.agent.session, PROJECTION_KEYS)
      return snapshot?.values ?? {}
    } catch {
      return {}
    }
  }

  function syncStatus(rec) {
    const liveStatus = rec.agent?.status === 'running' ? 'running' : 'idle'
    rec.status = liveStatus
    if (liveStatus === 'running') {
      if (rec.runningSince == null) {
        rec.runningSince = rec.activity.openSince ?? rec.activity.stepSince ?? Date.now()
      }
    } else {
      rec.runningSince = null
      rec.activity.liveText = ''
      rec.activity.liveThinking = false
      rec.activity.streaming = false
    }
  }

  function recordFor(agent) {
    const id = String(agent.id)
    let rec = records.get(id)
    if (rec) {
      rec.agent = agent
      return rec
    }
    const header = agent.session?.header ?? {}
    rec = {
      id,
      agent,
      origin: header.origin ?? null,
      parentId: typeof header.parentSession === 'string' ? header.parentSession : null,
      cwd: typeof header.cwd === 'string' ? header.cwd : '',
      createdAt: typeof header.createdAt === 'number' ? header.createdAt : 0,
      activity: createActivity(),
      runningSince: null,
      status: 'idle',
    }
    records.set(id, rec)
    try {
      const events = agent.session?.snapshotEvents?.() ?? []
      for (const event of events) {
        applySessionEvent(rec.activity, event, rec.cwd)
      }
    } catch {
      // A live Agent can still be shown from its registry status even if a
      // particular historical payload cannot be folded.
    }
    syncStatus(rec)
    return rec
  }

  // Seed the registry once. Existing agents may already be mid-turn when this
  // package is installed or hot-reloaded, so folding their log establishes the
  // correct pending tools and running duration immediately.
  try {
    for (const agent of ctx.agents.list()) {
      try {
        recordFor(agent)
      } catch {
        // One malformed agent must not disable the rest of the radar.
      }
    }
  } catch {
    // The registry is optional at the moment of hot reload; events will seed it.
  }

  ctx.on('agent/created', ({ agent }) => {
    if (disposed || !agent) return
    try {
      recordFor(agent)
      scheduleFlush()
    } catch {
      // Never reject the serial agent/created dispatch from an observer.
    }
  }, { global: true })

  ctx.on('agent/disposed', ({ agent }) => {
    if (disposed || !agent) return
    records.delete(String(agent.id))
    scheduleFlush()
  }, { global: true })

  ctx.on('agent/status', ({ agent, status }) => {
    if (disposed || !agent) return
    try {
      const rec = recordFor(agent)
      rec.status = status === 'running' ? 'running' : 'idle'
      if (rec.status === 'running') {
        if (rec.runningSince == null) rec.runningSince = rec.activity.openSince ?? Date.now()
      } else {
        rec.runningSince = null
        rec.activity.liveText = ''
        rec.activity.liveThinking = false
        rec.activity.streaming = false
      }
      scheduleFlush()
    } catch {
      // Observation only.
    }
  }, { global: true })

  ctx.on('session/event', (session, event) => {
    if (disposed || !session || !event) return
    const rec = records.get(String(session.id))
    if (!rec) return
    try {
      applySessionEvent(rec.activity, event, rec.cwd)
      scheduleFlush()
    } catch {
      // Observation only; a bad payload stays out of the durable log's way.
    }
  }, { global: true })

  ctx.on('agent/assistant-stream', ({ agent, frame }) => {
    if (disposed || !agent || !frame || !isVisibleStreamChunk(frame)) return
    const rec = records.get(String(agent.id))
    if (!rec) return
    try {
      applyStreamFrame(rec.activity, frame)
      scheduleFlush()
    } catch {
      // Observation only.
    }
  }, { global: true })

  function rootOf(rec) {
    let current = rec
    let guard = 0
    while (current && current.origin === 'subagent' && current.parentId && guard < 64) {
      const parent = records.get(current.parentId)
      if (!parent) return { rootId: current.parentId, root: null }
      current = parent
      guard += 1
    }
    return { rootId: current.id, root: current }
  }

  function depthOf(rec) {
    let depth = 0
    let current = rec
    let guard = 0
    while (current && current.origin === 'subagent' && current.parentId && guard < 64) {
      depth += 1
      current = records.get(current.parentId)
      guard += 1
    }
    return depth
  }

  function makeView(rec, meta) {
    const activity = rec.activity
    const phase = phaseOf(activity, rec.status)
    const rawTools = phase === 'tool' || phase === 'preparing' ? activeTools(activity) : []
    const tools = rawTools.slice(0, MAX_TOOLS).map(tool => ({
      name: typeof tool.name === 'string' ? tool.name : 'tool',
      summary: typeof tool.summary === 'string' ? tool.summary : '',
      startedAt: typeof tool.startedAt === 'number' ? tool.startedAt : (rec.activity.stepSince ?? 0),
    }))
    const approvals = phase === 'approval'
      ? [...activity.approvals.values()].slice(0, 4).map(item => ({
        toolName: typeof item.toolName === 'string' ? item.toolName : 'tool',
        reason: typeof item.reason === 'string' ? clipText(item.reason, 180) : '',
        askedAt: typeof item.askedAt === 'number' ? item.askedAt : 0,
      }))
      : []
    return {
      id: rec.id,
      role: rec.origin === 'subagent' ? 'subagent' : 'root',
      depth: meta.depth,
      name: meta.name,
      path: meta.path,
      label: meta.label,
      status: rec.status,
      phase,
      since: rec.status === 'running' ? rec.runningSince : null,
      turn: typeof activity.turn === 'number' ? activity.turn : null,
      step: typeof activity.step === 'number' ? activity.step : null,
      tools,
      toolsTotal: rawTools.length,
      approvals,
      liveText: phase === 'writing' ? tailText(activity.liveText, 220) : '',
      updatedAt: typeof activity.lastEventAt === 'number' ? activity.lastEventAt : null,
    }
  }

  function buildSnapshot() {
    const now = Date.now()
    const entries = []
    for (const rec of records.values()) {
      const live = ctx.agents.get(rec.id)
      if (!live) continue
      rec.agent = live
      syncStatus(rec)
      const values = readProjection(rec)
      entries.push({
        rec,
        values,
        title: typeof values.title === 'string' ? values.title.trim() : '',
      })
    }

    // A parent's durable catalog is the source of its direct children's names
    // and creation labels. The catalog includes cold children too; only agents
    // that are live in ctx.agents become rows.
    const catalogByChild = new Map()
    for (const entry of entries) {
      const catalog = entry.values.subagentCatalog
      if (!Array.isArray(catalog)) continue
      for (const child of catalog) {
        if (!child || typeof child !== 'object' || typeof child.id !== 'string') continue
        catalogByChild.set(child.id, child)
      }
    }

    function viewMeta(rec) {
      const entry = catalogByChild.get(rec.id)
      const values = rec.values ?? {}
      const ownSubagent = values.subagent && typeof values.subagent === 'object' ? values.subagent : null
      if (rec.origin !== 'subagent') {
        return { depth: 0, name: 'lead', path: 'lead', label: '' }
      }
      const segments = []
      let current = rec
      let guard = 0
      while (current && current.origin === 'subagent' && guard < 64) {
        const catalogEntry = catalogByChild.get(current.id)
        if (catalogEntry && typeof catalogEntry.name === 'string' && catalogEntry.name) {
          segments.unshift(catalogEntry.name)
        }
        current = current.parentId ? records.get(current.parentId) : undefined
        guard += 1
      }
      const ownName = segments[segments.length - 1] ??
        (entry && typeof entry.name === 'string' && entry.name ? entry.name : null)
      const label = clipText(
        (ownSubagent && typeof ownSubagent.label === 'string' && ownSubagent.label) ||
        (entry && typeof entry.label === 'string' && entry.label) || '',
        120,
      )
      return {
        depth: depthOf(rec),
        name: ownName,
        path: segments.length > 0 ? segments.join('/') : ownName,
        label,
      }
    }

    // Attach per-view metadata before building groups.
    for (const entry of entries) entry.rec.values = entry.values
    const views = new Map()
    for (const entry of entries) {
      const meta = viewMeta(entry.rec)
      views.set(entry.rec.id, makeView(entry.rec, meta))
    }

    const groupsById = new Map()
    let rootRunning = 0
    let subRunning = 0
    for (const entry of entries) {
      const { rec } = entry
      const { rootId, root } = rootOf(rec)
      let group = groupsById.get(rootId)
      if (!group) {
        group = { id: rootId, title: '', active: false, agents: [] }
        groupsById.set(rootId, group)
      }
      if (rec.status === 'running') {
        if (rec.origin === 'subagent') subRunning += 1
        else rootRunning += 1
      }
      group.agents.push(rec.id)
    }

    const entryById = new Map(entries.map(entry => [entry.rec.id, entry]))
    for (const group of groupsById.values()) {
      const members = group.agents.map(id => entryById.get(id)).filter(Boolean)
      const rootEntry = members.find(entry => entry.rec.id === group.id)
      group.title = rootEntry?.title || ''
      group.agents = members
        .map(entry => ({ rec: entry.rec, view: views.get(entry.rec.id) }))
        .filter(item => item.view)
        .sort((left, right) => {
          const ld = left.view.depth ?? 0
          const rd = right.view.depth ?? 0
          if (ld !== rd) return ld - rd
          const lt = left.rec.createdAt ?? 0
          const rt = right.rec.createdAt ?? 0
          if (lt !== rt) return lt - rt
          return String(left.rec.id).localeCompare(String(right.rec.id))
        })
        .map(item => item.view)
      const running = group.agents.filter(agent => agent.status === 'running')
      group.running = running.length
      group.earliestRunningSince = running.reduce(
        (min, agent) => agent.since != null && agent.since < min ? agent.since : min,
        Number.POSITIVE_INFINITY,
      )
      group.lastActivityAt = group.agents.reduce(
        (max, agent) => agent.updatedAt != null && agent.updatedAt > max ? agent.updatedAt : max,
        0,
      )
    }

    const groups = [...groupsById.values()]
      .sort((left, right) => {
        if (left.running !== right.running) return right.running - left.running
        if (left.earliestRunningSince !== right.earliestRunningSince) {
          return left.earliestRunningSince - right.earliestRunningSince
        }
        if (left.lastActivityAt !== right.lastActivityAt) {
          return right.lastActivityAt - left.lastActivityAt
        }
        return String(left.id).localeCompare(String(right.id))
      })
      .map(group => ({
        id: group.id,
        title: group.title,
        running: group.running,
        lastActivityAt: group.lastActivityAt,
        agents: group.agents,
      }))

    const running = rootRunning + subRunning
    return {
      v: 1,
      now,
      counts: {
        running,
        rootRunning,
        subRunning,
        idle: Math.max(0, entries.length - running),
        live: entries.length,
      },
      groups,
    }
  }

  function removeClient(res) {
    if (!clients.delete(res)) return
    try {
      res.end()
    } catch {
      // Already closed by the peer.
    }
  }

  function encodeEvent(event, payload) {
    return `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`
  }

  function sendEvent(res, event, payload) {
    if (res.writableEnded || res.destroyed) {
      clients.delete(res)
      return
    }
    try {
      res.write(encodeEvent(event, payload))
    } catch {
      clients.delete(res)
    }
  }

  function writeSnapshot(res) {
    try {
      sendEvent(res, 'snapshot', buildSnapshot())
    } catch (error) {
      sendEvent(res, 'radar-error', { message: String(error?.message ?? error) })
    }
  }

  function broadcastSnapshot() {
    if (disposed || clients.size === 0) return
    try {
      const snapshot = buildSnapshot()
      for (const res of [...clients]) sendEvent(res, 'snapshot', snapshot)
    } catch (error) {
      for (const res of [...clients]) {
        sendEvent(res, 'radar-error', { message: String(error?.message ?? error) })
      }
      return
    }
  }

  function flush() {
    flushTimer = null
    broadcastSnapshot()
  }

  function scheduleFlush() {
    if (disposed || clients.size === 0 || flushTimer) return
    flushTimer = setTimeout(flush, FLUSH_DELAY_MS)
    flushTimer.unref?.()
  }

  function shutdown() {
    disposed = true
    if (flushTimer) {
      clearTimeout(flushTimer)
      flushTimer = null
    }
    for (const res of [...clients]) removeClient(res)
    clients.clear()
    records.clear()
  }

  function streamHandler(req, res) {
    if (disposed) {
      res.statusCode = 503
      res.end()
      return
    }
    if (req.method !== 'GET') {
      res.writeHead(405, { Allow: 'GET' })
      res.end()
      return
    }
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no',
    })
    res.write('retry: 1500\n\n')
    clients.add(res)

    const cleanup = () => {
      clients.delete(res)
    }
    req.on('close', cleanup)
    res.on('close', cleanup)
    res.on('error', cleanup)

    // First frame is immediate and reflects the current state, not a later
    // debounced batch.
    writeSnapshot(res)
  }

  ctx.effect(() => {
    const disposeRoute = ctx.webServer.register({
      kind: 'exact',
      path: STREAM_PATH,
      auth: 'required',
      handler: streamHandler,
    })
    const heartbeat = setInterval(() => {
      if (disposed) return
      // A fresh snapshot doubles as the measurable liveness heartbeat: the
      // Client updates "updated at" and resets its stall watchdog on it.
      broadcastSnapshot()
    }, HEARTBEAT_MS)
    heartbeat.unref?.()
    return () => {
      clearInterval(heartbeat)
      try {
        disposeRoute()
      } finally {
        shutdown()
      }
    }
  }, 'agent-radar: authenticated live stream and registry observation')
}
