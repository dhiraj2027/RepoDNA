import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Folder, FileCode2 } from 'lucide-react'
import { link } from './api'
export function Files({ nodes, selected, onSelect, onFold }) {
  const [search, setSearch] = useState(''),
    [collapsed, collapse] = useState([]),
    [max, setMax] = useState(100)
  const results = nodes.filter((n) =>
    (n.file + ' ' + n.name).toLowerCase().includes(search.toLowerCase()),
  )
  const tree = new Map()
  for (const n of results.slice(0, max)) {
    let parent = tree
    for (const part of (n.file || n.id).split('/').slice(0, -1)) {
      if (!parent.has(part)) parent.set(part, new Map())
      parent = parent.get(part)
    }
    parent.set(Symbol(), n)
  }
  function render(branch, prefix = '') {
    return [...branch].map(([part, n]) => {
      if (!(n instanceof Map))
        return (
          <button
            key={n.id}
            title={n.id}
            className={n.id === selected ? 'active' : ''}
            onClick={() => onSelect(n.id)}
          >
            <FileCode2 />
            {n.name}
            {n.type !== 'file' && ' · ' + n.line}
          </button>
        )
      const path = prefix + part,
        closed = collapsed.includes(path)
      return (
        <div key={path}>
          <button
            aria-expanded={!closed}
            onClick={() => {
              const value = closed ? collapsed.filter((f) => f !== path) : [...collapsed, path]
              collapse(value)
              onFold?.(value)
            }}
          >
            <Folder />
            {part} {closed ? '＋' : '−'}
          </button>
          {!closed && <div className="pl-3">{render(n, path + '/')}</div>}
        </div>
      )
    })
  }
  return (
    <section className="tree panel">
      <input
        type="search"
        placeholder="Find file or symbol"
        aria-label="Search nodes"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      {render(tree)}
      {!results.length && <p>No matches</p>}
      {results.length > max && <button onClick={() => setMax(max + 100)}>Show more</button>}
    </section>
  )
}
export function References({ repo, node }) {
  const { files, graph } = repo.analysis
  const file = files.find((f) => f.path === node.file)
  return (
    <div className="refs">
      <small>
        {node.type} · {node.incoming} in / {node.outgoing} out
      </small>
      <h2>{node.name}</h2>
      {node.params && <p>({node.params.join(', ')})</p>}
      {file && (
        <>
          <Link
            to={
              link(repo.id, 'code', node.file, node.line) +
              (node.type === 'file' ? '' : '&symbol=' + encodeURIComponent(node.id))
            }
          >
            {node.file} L{node.line}–{node.end}
          </Link>
          {!file.supported && <p>Text only · no semantic analysis</p>}
          {['imports', 'exports'].map((key) => (
            <details key={key}>
              <summary>
                {key} ({file[key]?.length || 0})
              </summary>
              {file[key]?.map((i, index) => (
                <Link key={index} to={link(repo.id, 'code', file.path, i.line)}>
                  {i.specifier || i.name || 'dynamic'} · L{i.line} {i.category}
                </Link>
              ))}
            </details>
          ))}
        </>
      )}
      {['from', 'to'].map((side) => (
        <div key={side}>
          <h3>{side === 'from' ? 'Dependencies' : 'Dependents'}</h3>
          {graph.edges
            .filter((e) => e[side] === node.id)
            .map((e, i) => (
              <Link key={i} to={link(repo.id, 'code', e.file, e.line)}>
                {e.kind} ·{' '}
                {graph.nodes.find((n) => n.id === e[side === 'from' ? 'to' : 'from'])?.name} ·{' '}
                {e.file}:{e.line}
              </Link>
            ))}
        </div>
      ))}
    </div>
  )
}
