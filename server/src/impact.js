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
  // Project calls onto the target file or caller file without mutating the stored graph.
  const edges = [...graph.edges]
  for (const e of graph.edges) {
    if (
      expected === 'file' &&
      nodes.get(e.to)?.file === target &&
      e.file !== target &&
      e.to !== target
    )
      edges.push({ ...e, to: target })
    if (expected === 'export' && e.to === target && e.file !== selected.file && e.file !== e.from)
      edges.push({ ...e, from: e.file })
  }
  if (expected === 'package')
    for (const f of files)
      for (const c of f.calls || []) {
        if (c.index !== undefined && f.imports[c.index].target === target)
          edges.push({ ...c, to: target })
      }
  if (expected === 'export')
    for (const f of files) {
      for (const i of f.imports || []) {
        if (i.target !== selected.file) continue
        const names = declaration.exports.filter((e) => e.id === target).map((e) => e.name)
        if (
          i.bindings.some((b) => names.includes(b.name)) ||
          f.exports.some((e) => e.id === target)
        )
          edges.push({ from: f.path, to: target, file: f.path, line: i.line, kind: i.kind })
      }
    }
  const evidence = new Map(edges.map((e) => [JSON.stringify([e.from, e.to]), e]))
  const { reverse } = adjacency(nodes.keys(), edges)
  const { distance, parent } = bfs(reverse, target)
  const affected = []
  let direct = 0,
    uncertain = 0
  for (const [id, steps] of distance) {
    if (!steps) continue
    const e = evidence.get(JSON.stringify([id, parent.get(id)]))
    const inferred =
      e.kind === 'dynamic' ||
      (action === 'Change signature' && !['call', 'render'].includes(e.kind))
    if (inferred) uncertain++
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
