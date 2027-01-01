import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useData } from './api'
import { compare, fileEvolution } from '../../shared/compare'
import Graph from './Graph'
export default function Timeline({ repo, history: { commits, limited } }) {
  const [params, setParams] = useSearchParams()
  const index = Math.max(
    0,
    commits.findIndex((c) => c.hash === params.get('node')),
  )
  const compareIndex = commits.findIndex((c) => c.hash === params.get('from'))
  const base = compareIndex < 0 ? commits.length - 1 : compareIndex
  const [playing, play] = useState(false)
  const traced = params.get('file')
  const evolution = traced
    ? fileEvolution(
        commits,
        commits.findIndex((c) => c.hash === params.get('at')),
        traced,
      )
    : []
  function follow(file) {
    play(false)
    setParams({
      node: commits[index].hash,
      from: commits[base].hash,
      ...(file ? { file, at: commits[index].hash } : {}),
    })
  }
  // BrowserRouter updates the URL before React finishes rendering a transition.
  // Merge only the changed field so rapid actions preserve the last navigation.
  function change(field, i, replace = false) {
    const next = new URLSearchParams(window.location.search)
    next.set(field, commits[i].hash)
    setParams(next, { replace })
  }
  const set = (i) => change('node', i, playing)
  const choose = (i) => change('from', i)
  const current = commits[index],
    path = '/' + repo.id + '/commits/'
  const selected = useData(path + current.hash)
  const original = useData(path + commits[base].hash, !!selected.data)
  const diff = selected.data && original.data && compare(original.data, selected.data)
  function jump(i) {
    set(i)
    play(false)
  }
  useEffect(() => {
    if (!playing || !diff) return
    if (!index) {
      play(false)
      return
    }
    const timer = setTimeout(() => set(index - 1), 2000)
    return () => clearTimeout(timer)
  }, [playing, index, base, !!diff])
  const error = selected.error || original.error
  useEffect(() => {
    if (error) play(false)
  }, [error])
  return (
    <>
      <h1>Time machine</h1>
      <p>
        {commits.length} first-parent commits ·{' '}
        {limited ? 'History limited to the configured window' : 'Start of history included'}
      </p>
      <div className="tools">
        <button disabled={index === commits.length - 1} onClick={() => jump(index + 1)}>
          Older
        </button>
        <button
          disabled={commits.length < 2}
          onClick={() => {
            if (!playing && !index) set(commits.length - 1)
            play(!playing)
          }}
        >
          {playing ? 'Pause' : 'Play'}
        </button>
        <button disabled={!index} onClick={() => jump(index - 1)}>
          Newer
        </button>
        <label>
          Compare from{' '}
          <select aria-label="Compare from" value={base} onChange={(e) => choose(+e.target.value)}>
            {commits.map((c, i) => (
              <option key={c.hash} value={i}>
                {c.hash.slice(0, 7)} · {c.message}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="split">
        <section className="min-w-0">
          {error ? (
            <p role="alert">
              {error.message}
              <button
                onClick={() => {
                  selected.refetch()
                  original.refetch()
                }}
              >
                Retry
              </button>
            </p>
          ) : selected.data ? (
            <Graph key={current.hash} mode="files" graph={selected.data} />
          ) : (
            <p>Reading Git objects…</p>
          )}
          {diff && (
            <div className="panel pad mt-4">
              <h2>Revision comparison</h2>
              {Object.entries(diff).map(([k, v]) => (
                <details key={k}>
                  <summary>
                    {v.nodes.length} nodes and {v.edges.length} edges {k}
                  </summary>
                  {v.nodes.map((n) => (
                    <p key={n.id}>{n.id}</p>
                  ))}
                  {v.edges.map((e, i) => (
                    <p key={i}>
                      {e.from} → {e.to} ({e.kind})
                    </p>
                  ))}
                </details>
              ))}
            </div>
          )}
        </section>
        <section className="panel pad overflow-auto max-h-[80vh]">
          <h2>{current.message}</h2>
          <p>
            {current.author} · {current.date.slice(0, 10)}
          </p>
          <code className="text-emerald-300">
            {current.hash.slice(0, 7)} +{current.insertions} −{current.deletions}
          </code>
          {evolution.length > 0 && (
            <section aria-label="File history" className="my-4">
              <div className="tools">
                <h3>File history</h3>
                <button onClick={() => follow('')}>Stop following</button>
              </div>
              <p>Changes in this history window, including Git-detected renames.</p>
              {evolution.map(({ index: i, file }) => (
                <button
                  key={commits[i].hash}
                  className={'row ' + (index === i ? 'active' : '')}
                  aria-current={index === i ? 'step' : undefined}
                  onClick={() => jump(i)}
                >
                  <code>{commits[i].hash.slice(0, 7)}</code>
                  <span>
                    {file.status} · {file.path}
                  </span>
                </button>
              ))}
            </section>
          )}
          <details open>
            <summary>{current.files.length} changed files</summary>
            {current.files.map((f) => (
              <button
                key={f.path}
                className="row"
                onClick={() => follow(f.path)}
                aria-label={'Follow ' + f.path}
              >
                <span>
                  {f.status} {f.oldPath && f.oldPath + ' → '}
                  {f.path}
                </span>
                <small className="ml-auto">Follow</small>
              </button>
            ))}
          </details>
          <h3>Commits</h3>
          {commits.map((c, i) => (
            <button
              className={'row ' + (index === i ? 'active' : '')}
              key={c.hash}
              onClick={() => jump(i)}
            >
              {c.hash.slice(0, 7)} · {c.message}
            </button>
          ))}
        </section>
      </div>
    </>
  )
}
