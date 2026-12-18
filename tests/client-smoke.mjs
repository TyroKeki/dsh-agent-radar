import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const source = fs.readFileSync(path.join(root, 'client.js'), 'utf8')

function loadClientModule() {
  let definition
  const window = { __ModuleLoader__: { load(value) { definition = value } } }
  vm.runInNewContext(source, {
    window, console, setTimeout, clearTimeout,
    EventSource: undefined, location: { href: 'http://127.0.0.1:1/' },
  }, { filename: 'client.js' })
  assert.ok(definition, 'module loader receives a definition')
  assert.equal(definition.id, '@local/dsh-agent-radar')
  const reactStub = {
    createElement() { return {} }, Fragment: Symbol('Fragment'), useState() {}, useEffect() {},
    useSyncExternalStore(_subscribe, getSnapshot) { return getSnapshot() },
  }
  const plugin = definition.factory(name => {
    if (name === 'react') return reactStub
    throw new Error(`unexpected require(${name})`)
  })
  return { definition, plugin }
}

function applyToFakeContext(plugin) {
  const registrations = []
  const injections = []
  const effects = []
  let dictionaries
  const ctx = {
    locale: {
      bind: () => (key) => key,
      register: (namespace, value) => { dictionaries = value; return () => {} },
    },
    effect: (callback) => { effects.push(callback()) },
    slots: {
      inject: (owner, callback) => { injections.push(owner); return callback() },
      register: (options, component) => { registrations.push({ options, component }); return () => {} },
    },
  }
  plugin.apply(ctx)
  return { registrations, injections, effects, dictionaries }
}

test('client factory registers the global panel, icon, trailing count and dictionaries', () => {
  const { plugin } = loadClientModule()
  assert.deepEqual(Array.from(plugin.inject), ['slots', 'locale'])
  const { registrations, injections, effects, dictionaries } = applyToFakeContext(plugin)
  assert.deepEqual(Array.from(injections), ['sidebar.panellist', 'sidebar.panellist.trailing', 'main'])
  const options = registrations.map(entry => entry.options)
  assert.deepEqual(options.find(item => item.name === 'sidebar.panellist').id, 'agent-radar')
  assert.deepEqual(options.find(item => item.name === 'sidebar.panellist.trailing').id, 'agent-radar')
  assert.deepEqual(options.find(item => item.name === 'main').key, 'agent-radar')
  assert.deepEqual(Object.keys(dictionaries).sort(), ['en', 'zh'])
  assert.deepEqual(Object.keys(dictionaries.zh).sort(), Object.keys(dictionaries.en).sort())
  for (const [locale, dict] of Object.entries(dictionaries)) {
    for (const value of Object.values(dict)) assert.equal(typeof value, 'string', `${locale} dictionary values are strings`)
  }
  for (const effect of effects) if (typeof effect === 'function') effect()
})

test('every literal translate key used by client.js is in both dictionaries', () => {
  const { plugin } = loadClientModule()
  const { dictionaries, effects } = applyToFakeContext(plugin)
  try {
    const keys = new Set()
    for (const match of source.matchAll(/\bt\(['"]([^'"]+)['"]/g)) keys.add(match[1])
    for (const key of keys) {
      assert.ok(key in dictionaries.zh, `missing zh key: ${key}`)
      assert.ok(key in dictionaries.en, `missing en key: ${key}`)
    }
    // Every tool-verb reference must resolve in both dictionaries too.
    const block = source.match(/const VERB_KEYS = \{([\s\S]*?)\n    \}/)
    assert.ok(block, 'VERB_KEYS exists')
    const verbIds = [...block[1].matchAll(/:\s*'([a-z_]+)'/g)].map(match => match[1])
    assert.ok(verbIds.length >= 20)
    for (const id of verbIds) {
      assert.ok(`verb.${id}` in dictionaries.zh, `missing zh verb.${id}`)
      assert.ok(`verb.${id}` in dictionaries.en, `missing en verb.${id}`)
    }
  } finally {
    for (const effect of effects) if (typeof effect === 'function') effect()
  }
})

test('manifest exports and locale metadata are complete', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
  assert.equal(manifest.type, 'module')
  assert.equal(manifest.dsh.bundle.patch, './cordis.patch.yml')
  assert.equal(manifest.dsh.client.platform, 'web')
  for (const exported of ['./index.js', './client.js', './locale/en.json', './locale/zh.json', './icon.svg']) {
    assert.ok(fs.existsSync(path.resolve(root, exported)), `missing ${exported}`)
  }
  for (const localeFile of ['locale/en.json', 'locale/zh.json']) {
    const text = fs.readFileSync(path.join(root, localeFile), 'utf8')
    const parsed = JSON.parse(text)
    assert.ok(parsed.meta.title.length > 1)
    assert.ok(parsed.meta.description.length > 20)
    assert.equal(parsed.meta.detail, undefined)
  }
  const icon = fs.statSync(path.join(root, 'icon.svg'))
  assert.ok(icon.size > 100 && icon.size < 256 * 1024)
  const svg = fs.readFileSync(path.join(root, 'icon.svg'), 'utf8')
  assert.match(svg, /^<svg[^>]+width="36"[^>]+height="36"/)
  assert.doesNotMatch(svg, /<script|<style|on[a-z]+=|<text/i)
})
