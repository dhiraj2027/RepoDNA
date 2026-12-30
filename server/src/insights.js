const rank = (map) => [...map].sort((a, b) => b[1] - a[1])
const count = (map, key) => map.set(key, (map.get(key) || 0) + 1)
export function contributions(commits) {
  const people = new Map(),
    changes = new Map(),
    modules = new Map()
  for (const c of commits) {
    if (!people.has(c.author))
      people.set(c.author, {
        name: c.author,
        files: new Map(),
        modules: new Map(),
        recent: c.message,
        count: 0,
      })
    const person = people.get(c.author)
    person.count++
    for (const { path } of c.files) {
      const folder = path.includes('/') ? path.split('/')[0] : '(root)'
      count(changes, path)
      count(person.files, path)
      count(person.modules, folder)
      if (!modules.has(folder)) modules.set(folder, new Map())
      count(modules.get(folder), c.author)
    }
  }
  const contributors = [...people.values()].map((person) => ({
    ...person,
    files: rank(person.files).slice(0, 5),
    modules: rank(person.modules),
  }))
  const concentration = [...modules].map(([folder, authors]) => {
    const [name, n] = rank(authors)[0]
    return {
      folder,
      name,
      share: Math.round((100 * n) / [...authors.values()].reduce((a, b) => a + b, 0)),
    }
  })
  return { contributors, concentration, churn: rank(changes) }
}
export function insights({ history, files, graph }) {
  const stats = contributions(history.commits)
  const churn = new Map(stats.churn)
  const health = []
  const nodes = new Map(graph.nodes.map((n) => [n.id, n]))
  const used = new Set(graph.edges.map((e) => e.to))
  const names = new Set()
  for (const f of files)
    for (const i of f.imports || []) for (const b of i.bindings) names.add(i.target + '#' + b.name)
  for (const group of graph.cycles) {
    const node = nodes.get(group[0])
    health.push({
      type: 'Circular dependency',
      file: node.file,
      line: node.line,
      severity: 'High',
      reason: 'Mutually reachable group: ' + group.join(', '),
      tip: 'Check initialization order or extract shared logic.',
      confidence: 'Resolved static cycle',
    })
  }
  for (const f of files) {
    const node = nodes.get(f.path)
    const flag = (type, line, reason, tip, severity = 'Medium', confidence = 'Static heuristic') =>
      health.push({ type, file: f.path, line, reason, tip, severity, confidence })
    if (f.lines > 400)
      flag('Large file', 1, f.lines + ' lines', 'Split independent responsibilities.')
    if (node.incoming >= 8)
      flag(
        'Highly connected',
        1,
        node.incoming + ' consumers',
        'Review changes with downstream tests.',
      )
    if (node.outgoing >= 10)
      flag('High coupling', 1, node.outgoing + ' dependencies', 'Separate unrelated collaborators.')
    for (const i of f.imports || []) {
      if (i.category === 'unresolved')
        flag(
          'Unresolved import',
          i.line,
          i.specifier,
          'Check the path or alias configuration.',
          'High',
          'Resolution may depend on a bundler',
        )
      for (const b of i.bindings)
        if (b.unused)
          flag(
            'Unused import',
            i.line,
            b.local + ' has no lexical references',
            'Check for side effects before removing.',
            'Low',
            'Babel binding',
          )
    }
    for (const e of f.exports || []) {
      if (
        !e.id ||
        used.has(e.id) ||
        names.has(f.path + '#' + e.name) ||
        names.has(f.path + '#*') ||
        /(^|\/)(index|main|app|page|route|layout)\.|\b(tests?|spec)\b/i.test(f.path)
      )
        continue
      flag(
        'Potentially unused export',
        e.line,
        e.name + ' has no resolved consumer',
        'Check public contracts and framework entry points.',
        'Low',
        'External and dynamic consumers may exist',
      )
    }
    for (const s of f.symbols || []) {
      if (s.end - s.line + 1 > 60)
        flag(
          'Large function',
          s.line,
          s.name + ' spans ' + (s.end - s.line + 1) + ' lines',
          'Extract independent steps.',
        )
      if (s.complexity >= 10) {
        flag(
          'High complexity',
          s.line,
          s.name + ' has complexity ' + s.complexity,
          'Simplify branching and test alternate paths.',
        )
        if (churn.get(f.path) >= 3)
          flag(
            'Complex hotspot',
            s.line,
            churn.get(f.path) + ' commits and complexity ' + s.complexity,
            'Prioritize regression tests.',
            'High',
          )
      }
    }
  }
  return { ...stats, health }
}
