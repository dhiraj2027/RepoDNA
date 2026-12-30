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
  const priority = (s) => (s.includes('*') ? s.indexOf('*') : Infinity)
  const paths = Object.entries(config.paths || {})
    .slice(0, 100)
    .sort(([a], [b]) => priority(b) - priority(a))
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
      for (const dir of [base, posix.join(base, 'index')])
        for (const ext of ['', '.js', '.jsx', '.mjs', '.cjs', '.json']) {
          const target = dir + ext
          if (Object.hasOwn(texts, target)) return { target, category: 'internal' }
        }
    if (bases.length || key.startsWith('/') || key.startsWith('#'))
      return { category: 'unresolved' }
    const packageName = key
      .split('/')
      .slice(0, key.startsWith('@') ? 2 : 1)
      .join('/')
    const id = 'pkg:' + packageName
    // A tree path cannot end in a slash. Reserve that spelling on collisions.
    return { target: Object.hasOwn(texts, id) ? id + '/' : id, category: 'external' }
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
      const parsed = cache.has(key)
        ? structuredClone(cache.get(key))
        : parseModule(path, texts[path])
      Object.assign(file, parsed)
      modules.set(path, file)
    } catch (e) {
      warnings.push(path + ':' + (e.loc?.line || 1) + ' • Could not parse source')
    }
  }
  progress('Resolving imports')
  for (const file of modules.values())
    for (const item of file.imports) Object.assign(item, resolve(file.path, item))
  const resolved = new Map()
  function lookup(path, label) {
    if (!path || !label) return
    const key = JSON.stringify([path, label])
    if (resolved.has(key)) return resolved.get(key)
    // Explicit bindings hide star exports. Two distinct candidates are ambiguous.
    const queue = [[path, label]],
      seen = new Set(),
      matches = new Set()
    for (let cursor = 0; cursor < queue.length; cursor++) {
      const [target, name] = queue[cursor]
      const file = modules.get(target)
      const token = JSON.stringify([target, name])
      if (!file || seen.has(token)) continue
      if (seen.size >= 100) return
      seen.add(token)
      const entry = file.exports.find((e) => e.name === name)
      if (entry) {
        if (entry.index !== undefined && entry.remote)
          queue.push([file.imports[entry.index].target, entry.remote])
        else matches.add(entry.id)
      } else if (name !== 'default') {
        for (const e of file.exports)
          if (e.name === '*') queue.push([file.imports[e.index].target, name])
      }
      if (matches.size > 1) break
    }
    const answer = matches.size === 1 ? [...matches][0] : undefined
    resolved.set(key, answer)
    return answer
  }
  for (const file of modules.values()) {
    for (const e of file.exports) if (!e.id && e.remote) e.id = lookup(file.path, e.name)
    for (const item of file.imports)
      for (const b of item.bindings) b.id = b.name === '*' ? undefined : lookup(item.target, b.name)
    for (const call of [...file.calls, ...file.references])
      if (call.index !== undefined) call.to = lookup(file.imports[call.index].target, call.remote)
  }
  progress('Building dependency graph')
  const facts = { files, warnings, symbols: files.flatMap((f) => f.symbols || []) }
  return { ...facts, graph: buildGraph(facts) }
}
