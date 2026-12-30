import { z } from 'zod'
import { adjacency, bfs } from '../../shared/graph.js'
import { problem } from './app.js'
const change = z.object({
  target: z.string(),
  action: z.enum([
    'Remove file',
    'Remove dependency',
    'Remove export',
    'Rename export',
    'Change signature',
  ]),
  proposal: z.string().trim().max(120).optional(),
})
export function simulate({ graph, files }, input) {
  const { target, action, proposal } = change.parse(input)
  const nodes = new Map(graph.nodes.map((n) => [n.id, n])),
    selected = nodes.get(target)
  const exported = files.some((f) => f.exports?.some((e) => e.id === target))
  const expected =
    action === 'Remove file' ? 'file' : action === 'Remove dependency' ? 'package' : 'export'
  if (
    !selected ||
    (expected === 'export'
      ? !exported || !['component', 'function'].includes(selected.type)
      : expected !== selected.type)
  )
    throw problem(400, 'Choose a compatible target.')
  if (['Rename export', 'Change signature'].includes(action) && !proposal)
    throw problem(400, 'Describe the proposed name or parameters.')
  const declaration = files.find((f) => f.path === selected.file)
  const checks = []
  if (action === 'Rename export') {
    if (!/^[a-zA-Z_$][\w$]*$/.test(proposal)) throw problem(400, 'Enter one identifier.')
    if (declaration.exports.some((e) => e.name === proposal))
      throw problem(400, 'This export name already exists.')
  }
  if (action === 'Change signature') {
    const params = proposal === '()' ? [] : proposal.split(',').map((s) => s.trim())
    if (params.some((p) => !/^[a-zA-Z_$][\w$]*$/.test(p)))
      throw problem(400, 'Use comma-separated parameter names or () for no parameters.')
    for (const f of files)
      for (const c of f.calls || [])
        if (c.to === target && c.arity !== params.length)
          checks.push({
            file: f.path,
            line: c.line,
            reason:
              c.arity === undefined
                ? 'Unknown argument count'
                : c.arity + ' arguments for ' + params.length + ' proposed parameters',
          })
  }
  // A changed export propagates through symbol relationships. Following every
  // file import here would include consumers of unrelated exports.
  const edges = []
  for (const e of graph.edges) {
    if (expected === 'file' && e.file === target) continue
    if (expected === 'export') {
      if (nodes.get(e.to)?.type === 'file') continue
      if (action !== 'Change signature' && e.to === target && e.file === selected.file) continue
      if (e.file !== nodes.get(e.to)?.file && e.file !== e.from) edges.push({ ...e, from: e.file })
    }
    edges.push(e)
    if (expected === 'file' && nodes.get(e.to)?.file === target && e.to !== target)
      edges.push({ ...e, to: target })
  }
  for (const f of files) {
    if (expected === 'package') {
      for (const c of [...(f.calls || []), ...(f.references || [])]) {
        if (c.index !== undefined && f.imports[c.index].target === target)
          edges.push({ ...c, to: target })
      }
    }
    if (expected !== 'export') continue
    for (const item of f.imports || [])
      for (const b of item.bindings)
        if (b.id)
          edges.push({ from: f.path, to: b.id, file: f.path, line: item.line, kind: item.kind })
    for (const e of f.exports || []) {
      if (e.index === undefined) continue
      const reexport = f.imports[e.index]
      const star =
        e.name === '*' &&
        reexport.target === selected.file &&
        declaration.exports.some(
          (x) =>
            x.id === target && x.name !== 'default' && !f.exports.some((y) => y.name === x.name),
        )
      if (e.id || star)
        edges.push({
          from: f.path,
          to: e.id || target,
          file: f.path,
          line: e.line,
          kind: 're-export',
        })
    }
  }
  // Prefer actual invocations to binding records and static links to dynamic ones.
  const evidence = new Map()
  const strength = (kind) => (kind === 'dynamic' ? 0 : ['call', 'render'].includes(kind) ? 2 : 1)
  for (const e of edges) {
    const key = JSON.stringify([e.from, e.to])
    const prior = evidence.get(key)
    if (!prior || strength(e.kind) > strength(prior.kind)) evidence.set(key, e)
  }
  const { reverse } = adjacency(nodes.keys(), edges)
  const { distance, parent } = bfs(reverse, target)
  const affected = [],
    uncertainNodes = new Set()
  let direct = 0,
    uncertain = 0
  for (const [id, steps] of distance) {
    if (!steps) continue
    const e = evidence.get(JSON.stringify([id, parent.get(id)]))
    const inferred =
      uncertainNodes.has(parent.get(id)) ||
      e.kind === 'dynamic' ||
      (action === 'Change signature' && !['call', 'render'].includes(e.kind))
    if (inferred) {
      uncertainNodes.add(id)
      uncertain++
    }
    if (steps === 1) direct++
    const n = nodes.get(id)
    affected.push({
      id,
      distance: steps,
      via: parent.get(id),
      kind: e.kind,
      file: e.file,
      line: e.line,
      inferred,
      test: /(^|\/)(__tests__|tests?)\/|\.(test|spec)\./.test(n.file),
    })
  }
  const indirect = affected.length - direct
  const score = Math.min(100, direct * 15 + indirect * 5)
  return {
    action,
    target,
    proposal,
    checks,
    direct,
    indirect,
    uncertain,
    score,
    risk: score >= 60 ? 'High' : score >= 25 ? 'Moderate' : 'Low',
    affected,
  }
}
