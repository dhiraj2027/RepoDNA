export function compare(before, after) {
  const diff = (a, b) => {
    const ids = new Set(b.nodes.map((n) => n.id))
    const keys = new Set(b.edges.map(key))
    return {
      nodes: a.nodes.filter((n) => !ids.has(n.id)),
      edges: a.edges.filter((e) => !keys.has(key(e))),
    }
  }
  const key = (e) => JSON.stringify([e.from, e.to, e.kind])
  return { added: diff(after, before), removed: diff(before, after) }
}
