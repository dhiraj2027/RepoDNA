// Trace one change in a newest-first window. A delete followed by an add at
// the same path describes two different files, even if their contents match.
export function fileEvolution(commits, index, path) {
  const anchor = commits[index]?.files.find((f) => f.path === path)
  if (!anchor) return []
  const rows = []
  let after = anchor
  for (let i = index - 1; i >= 0 && after.status !== 'D'; i--) {
    const file = commits[i].files.find(
      (f) => (f.oldPath ?? f.path) === after.path && f.status !== 'A',
    )
    if (!file) continue
    rows.push({ index: i, file })
    after = file
  }
  rows.reverse()
  rows.push({ index, file: anchor })
  let before = anchor
  for (let i = index + 1; i < commits.length && before.status !== 'A'; i++) {
    const file = commits[i].files.find((f) => f.path === (before.oldPath ?? before.path))
    if (!file) continue
    if (file.status === 'D') break
    rows.push({ index: i, file })
    before = file
  }
  return rows
}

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
