import { buildGraph } from '../../../shared/graph.js'
import { posix } from 'node:path'
import { parseModule } from './parse.js'
function resolver(texts, warnings) {
  let config = {}
  try {
    config =
      JSON.parse(texts['jsconfig.json'] || texts['tsconfig.json'] || '{}').compilerOptions || {}
  } catch {
    warnings.push('Invalid JSON alias configuration')
  }
  const paths = Object.entries(config.paths || {}).slice(0, 100)
  return (file, item) => {
    const key = item.specifier
    if (!key) return { category: 'dynamic' }
    let bases = []
    if (key.startsWith('.')) bases = [posix.join(posix.dirname(file), key)]
    else
      for (const [pattern, targets] of paths) {
        const [prefix, suffix = ''] = pattern.split('*')
        if (
          !Array.isArray(targets) ||
          !key.startsWith(prefix) ||
          !key.endsWith(suffix) ||
          (!pattern.includes('*') && key !== pattern)
        )
          continue
        bases = targets
          .slice(0, 10)
          .filter((t) => typeof t === 'string')
          .map((t) =>
            posix.join(
              typeof config.baseUrl === 'string' ? config.baseUrl : '.',
              t.replace('*', key.slice(prefix.length, key.length - suffix.length)),
            ),
          )
        break
      }
    for (const base of bases)
      for (const dir of [base, base + '/index'])
        for (const ext of ['', '.js', '.jsx', '.mjs', '.cjs', '.json']) {
          const target = dir + ext
          if (Object.hasOwn(texts, target)) return { target, category: 'internal' }
        }
    if (bases.length || key.startsWith('/') || key.startsWith('#'))
      return { category: 'unresolved' }
    return {
      target:
        'pkg:' +
        key
          .split('/')
          .slice(0, key.startsWith('@') ? 2 : 1)
          .join('/'),
      category: 'external',
    }
  }
}
export function analyze({ files, texts, warnings }, progress = () => {}, cache = new Map()) {
  progress('Parsing source code')
  const resolve = resolver(texts, warnings)
  const modules = new Map()
  for (const file of files) {
    const path = file.path
    if (!file.supported) continue
    try {
      const key = path + ':' + file.oid
      if (!cache.has(key)) cache.set(key, parseModule(path, texts[path]))
      const parsed = structuredClone(cache.get(key))
      Object.assign(file, parsed)
      modules.set(path, file)
    } catch (e) {
      warnings.push(path + ':' + (e.loc?.line || 1) + ' • Could not parse source')
    }
  }
  progress('Resolving imports')
  for (const file of modules.values())
    for (const item of file.imports) Object.assign(item, resolve(file.path, item))
  function lookup(path, label, seen = new Set()) {
    if (!path || !label || seen.size > 100 || seen.has(path + '\0' + label)) return
    seen.add(path + '\0' + label)
    const file = modules.get(path)
    if (!file) return
    const entry = file.exports.find((e) => e.name === label)
    if (entry) return entry.id || lookup(file.imports[entry.index]?.target, entry.remote, seen)
    if (label === 'default') return
    for (const e of file.exports.filter((e) => e.name === '*')) {
      const found = lookup(file.imports[e.index].target, label, seen)
      if (found) return found
    }
  }
  for (const file of modules.values()) {
    for (const e of file.exports) if (!e.id && e.remote) e.id = lookup(file.path, e.name)
    for (const call of file.calls)
      if (call.index !== undefined) call.to = lookup(file.imports[call.index].target, call.remote)
  }
  progress('Building dependency graph')
  const facts = { files, warnings, symbols: files.flatMap((f) => f.symbols || []) }
  return { ...facts, graph: buildGraph(facts) }
}
