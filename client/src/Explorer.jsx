import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import Graph from './Graph'
import { Files, References } from './Files'
export default function Explorer({ repo, graph }) {
  const [params] = useSearchParams()
  const [selected, pick] = useState(
    params.get('node') || graph.nodes.find((n) => n.outgoing)?.id || graph.nodes[0].id,
  )
  const node = graph.nodes.find((n) => n.id === selected)
  const [mode, setMode] = useState(node?.type === 'file' ? 'files' : 'functions'),
    [hidden, hide] = useState([]),
    [tree, toggle] = useState(true)
  const choices = (m) =>
    graph.nodes.filter((n) =>
      m === 'files' ? n.type === 'file' : !['file', 'package'].includes(n.type),
    )
  return (
    <>
      <div className="tools">
        <button onClick={() => toggle(!tree)}>{tree ? 'Hide' : 'Show'} tree</button>
        {['files', 'functions'].map((m) => (
          <button
            className={mode === m ? 'active' : ''}
            key={m}
            onClick={() => {
              setMode(m)
              hide([])
              pick(choices(m)[0]?.id)
            }}
          >
            {m}
          </button>
        ))}
      </div>
      <div className="explorer">
        {tree && (
          <Files
            key={mode}
            nodes={choices(mode)}
            selected={selected}
            onSelect={pick}
            onFold={hide}
          />
        )}
        <Graph
          key={'graph-' + mode}
          graph={graph}
          mode={mode}
          selected={selected}
          onSelect={pick}
          hidden={hidden}
        />
        {node && (
          <section className="panel pad inspector">
            <References node={node} repo={repo} />
          </section>
        )}
      </div>
    </>
  )
}
