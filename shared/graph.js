// All directed edges go from a consumer to a dependency.
export function adjacency(ids, edges) {
  const forward = new Map(),
    reverse = new Map()
  for (const id of ids) {
    forward.set(id, new Set())
    reverse.set(id, new Set())
  }
  for (const { from, to } of edges)
    if (forward.has(from) && reverse.has(to)) {
      forward.get(from).add(to)
      reverse.get(to).add(from)
    }
  return { forward, reverse }
}
export function bfs(graph, start) {
  const parent = new Map(),
    distance = new Map()
  if (!graph.has(start)) return { distance, parent }
  const queue = [start]
  distance.set(start, 0)
  for (let i = 0; i < queue.length; i++) {
    const id = queue[i]
    for (const next of graph.get(id))
      if (!distance.has(next)) {
        distance.set(next, distance.get(id) + 1)
        parent.set(next, id)
        queue.push(next)
      }
  }
  return { distance, parent }
}
export function pathTo({ distance, parent }, end) {
  if (!distance.has(end)) return []
  const path = [end]
  while (parent.has(end)) {
    end = parent.get(end)
    path.push(end)
  }
  return path.reverse()
}
// Explicit exit markers preserve DFS finishing order without recursive calls.
export function dfs(graph, start, visited = new Set()) {
  const stack = [[start, false]],
    post = []
  while (stack.length) {
    const [id, exit] = stack.pop()
    if (exit) {
      post.push(id)
      continue
    }
    if (visited.has(id) || !graph.has(id)) continue
    visited.add(id)
    stack.push([id, true])
    for (const next of graph.get(id)) if (!visited.has(next)) stack.push([next, false])
  }
  return post
}
export function components({ forward, reverse }) {
  const seen = new Set(),
    order = []
  for (const id of forward.keys())
    if (!seen.has(id)) for (const item of dfs(forward, id, seen)) order.push(item)
  seen.clear()
  const groups = []
  for (const id of order.reverse()) if (!seen.has(id)) groups.push(dfs(reverse, id, seen))
  return groups
}
export function topological({ forward, reverse }) {
  const degree = new Map([...reverse].map(([key, set]) => [key, set.size]))
  const order = [...forward.keys()].filter((id) => !degree.get(id))
  for (let i = 0; i < order.length; i++)
    for (const id of forward.get(order[i])) {
      const n = degree.get(id) - 1
      degree.set(id, n)
      if (!n) order.push(id)
    }
  return order.length === forward.size ? order : null
}
export function buildGraph({ files, symbols }) {
  const nodes = files
    .map((f) => ({
      id: f.path,
      name: f.path.split('/').pop(),
      file: f.path,
      line: 1,
      end: f.lines,
      type: 'file',
    }))
    .concat(symbols)
  const packages = new Set(),
    edges = [],
    keys = new Map()
  function add(from, to, kind, file, line) {
    const key = JSON.stringify([from, to, kind])
    if (keys.has(key)) {
      keys.get(key).lines.push(line)
      return
    }
    const edge = { from, to, kind, file, line, lines: [line] }
    keys.set(key, edge)
    edges.push(edge)
  }
  for (const file of files) {
    for (const i of file.imports || [])
      if (i.target) {
        if (i.category === 'external') packages.add(i.target)
        add(file.path, i.target, i.kind, file.path, i.line)
      }
    for (const c of [...(file.calls || []), ...(file.references || [])])
      if (c.to) add(c.from, c.to, c.kind, file.path, c.line)
  }
  for (const id of packages)
    nodes.push({ id, name: id.slice(4).replace(/\/$/, ''), type: 'package' })
  const graph = adjacency(
    nodes.map((n) => n.id),
    edges,
  )
  const cycles = components(graph).filter(
    (group) => group.length > 1 || graph.forward.get(group[0]).has(group[0]),
  )
  for (const n of nodes) {
    n.incoming = graph.reverse.get(n.id).size
    n.outgoing = graph.forward.get(n.id).size
  }
  return { nodes, edges, cycles }
}
