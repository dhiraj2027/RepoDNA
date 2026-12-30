import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import Graph from './Graph'
import { Files, References } from './Files'
export default function Explorer({ repo, graph }) {
  const [params, setParams] = useSearchParams()
  const [hidden, hide] = useState([]),
    [tree, toggle] = useState(true)
  const requested = graph.nodes.find((n) => n.id === params.get('node'))
  const mode = requested
    ? ['file', 'package'].includes(requested.type)
      ? 'files'
      : 'functions'
    : params.get('mode') === 'functions'
      ? 'functions'
      : 'files'
  const list = graph.nodes.filter((n) =>
    mode === 'files' ? n.type === 'file' : !['file', 'package'].includes(n.type),
  )
  const node = requested || list.find((n) => n.outgoing) || list[0]
  const selected = node?.id
  const pick = (id) => setParams({ mode, node: id })
  return (
    <>
      <div className="tools">
        <button onClick={() => toggle(!tree)}>{tree ? 'Hide' : 'Show'} tree</button>
        {['files', 'functions'].map((m) => (
          <button
            className={mode === m ? 'active' : ''}
            key={m}
            onClick={() => {
              if (mode !== m) {
                hide([])
                setParams({ mode: m })
              }
            }}
          >
            {m}
          </button>
        ))}
      </div>
      <div className="explorer">
        <div className={tree ? 'contents' : 'hidden'}>
          <Files key={mode} nodes={list} selected={selected} onSelect={pick} onFold={hide} />
        </div>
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
