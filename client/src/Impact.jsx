import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useMutation } from '@tanstack/react-query'
import { api, link } from './api'
import Graph from './Graph'
const actions = [
  'Remove file',
  'Remove export',
  'Rename export',
  'Change signature',
  'Remove dependency',
]
export default function Impact({ repo, files, graph }) {
  const [query] = useSearchParams()
  const [action, setAction] = useState(actions[0]),
    [target, setTarget] = useState(query.get('node') || ''),
    [proposal, describe] = useState(''),
    [limit, more] = useState(30)
  const sim = useMutation({ mutationFn: (body) => api.post('/' + repo.id + '/simulate', body) })
  const report = sim.data
  const exports = new Set(files.flatMap((f) => f.exports?.map((e) => e.id) || []))
  const options = graph.nodes.filter((n) =>
    action === actions[0]
      ? n.type === 'file'
      : action === actions[4]
        ? n.type === 'package'
        : exports.has(n.id) && ['component', 'function'].includes(n.type),
  )
  const id =
    options.find((n) => n.id === target)?.id ||
    options.find((n) => n.incoming)?.id ||
    options[0]?.id
  const lookup = new Map(graph.nodes.map((n) => [n.id, n]))
  const byId = new Map(report?.affected.map((a) => [a.id, a]))
  const colors =
    report &&
    Object.fromEntries(
      report.affected.map((a) => [
        a.id,
        a.inferred ? 'uncertain' : a.distance === 1 ? 'direct' : 'indirect',
      ]),
    )
  // Focus on propagation paths, leaving a few unaffected nodes for comparison.
  const visible = new Set([id, ...byId.keys()])
  const context = graph.nodes
    .filter((n) => !visible.has(n.id) && n.type === lookup.get(id)?.type)
    .slice(0, 3)
  const propagation = report
    ? {
        nodes: [...graph.nodes.filter((n) => visible.has(n.id)), ...context],
        edges: report.affected.map((a) => ({ from: a.id, to: a.via, kind: a.kind })),
        cycles: [],
      }
    : graph
  function path(a) {
    const labels = []
    while (a && labels.length < 30) {
      labels.push(lookup.get(a.id).name)
      a = byId.get(a.via)
    }
    return [...labels, a ? '…' : lookup.get(id).name].join(' → ')
  }
  function reset() {
    sim.reset()
    more(30)
  }
  return (
    <>
      <h1>Change impact</h1>
      <p>Estimate the reach of a change without modifying source.</p>
      <form
        className="tools"
        onSubmit={(e) => {
          e.preventDefault()
          sim.mutate({ action, target: id, proposal })
        }}
      >
        <select
          aria-label="Change"
          value={action}
          onChange={(e) => {
            setAction(e.target.value)
            setTarget('')
            describe('')
            reset()
          }}
        >
          {actions.map((a) => (
            <option key={a}>{a}</option>
          ))}
        </select>
        <select
          aria-label="Target"
          value={id || ''}
          onChange={(e) => {
            setTarget(e.target.value)
            reset()
          }}
        >
          {options.map((n) => (
            <option key={n.id} value={n.id}>
              {n.type === 'file' ? n.file : n.name + (n.file ? ' · ' + n.file : '')}
            </option>
          ))}
        </select>
        {[actions[2], actions[3]].includes(action) && (
          <input
            required
            aria-label="Proposal"
            placeholder={action === actions[2] ? 'New name' : 'New parameters'}
            value={proposal}
            onChange={(e) => {
              describe(e.target.value)
              reset()
            }}
          />
        )}
        <button className="primary" disabled={!id || sim.isPending}>
          {sim.isPending ? 'Computing…' : 'Simulate'}
        </button>
        <button
          type="button"
          onClick={() => {
            reset()
            describe('')
            setTarget('')
            setAction(actions[0])
          }}
        >
          Reset
        </button>
      </form>
      {!id && <p>No matching targets.</p>}
      {sim.error && <p role="alert">{sim.error.message}</p>}
      {report && (
        <div className="metrics">
          <strong>{report.direct} direct</strong>
          <strong>{report.indirect} indirect</strong>
          <strong>
            {report.risk} risk · {report.score}/100
          </strong>
        </div>
      )}
      <div className="split">
        <Graph
          key={action + Boolean(report)}
          graph={propagation}
          mode={
            report || action === actions[4] ? 'all' : action === actions[0] ? 'files' : 'functions'
          }
          selected={id}
          impact={colors}
        />
        <div className="panel pad overflow-auto max-h-[70vh]">
          <h2>{report ? report.action + ' · ' + lookup.get(id).name : 'How to read this graph'}</h2>
          <p>
            {proposal} Static references show possible impact. Runtime dispatch and compatibility
            are uncertain. The score adds 15 per direct and 5 per indirect node, capped at 100. It
            is not a probability.
          </p>
          {report?.checks.map((c, i) => (
            <Link
              className="text-amber-300 block!"
              key={i}
              to={link(repo.id, 'code', c.file, c.line)}
            >
              {c.reason} · {c.file}:{c.line}
            </Link>
          ))}
          {report?.affected.length === 0 && <p>No known consumers.</p>}
          {report?.affected.slice(0, limit).map((a) => {
            const n = lookup.get(a.id)
            return (
              <div key={a.id} className="mt-4 border-t border-slate-700 pt-3 wrap-anywhere">
                <small>
                  {n.type} {n.handler ? 'API handler' : ''} {a.test ? 'test' : ''} • distance{' '}
                  {a.distance} • {a.inferred ? 'uncertain' : a.kind}
                </small>
                <div>{path(a)}</div>
                <Link className="text-emerald-300" to={link(repo.id, 'code', a.file, a.line)}>
                  {a.file}:{a.line}
                </Link>
              </div>
            )
          })}
          {report?.affected.length > limit && (
            <button onClick={() => more(limit + 30)}>More paths</button>
          )}
        </div>
      </div>
    </>
  )
}
