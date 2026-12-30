import { useState } from 'react'
import { Link } from 'react-router-dom'
import { link } from './api'
export default function Health({ repo, symbols, health }) {
  const [severity, filter] = useState(''),
    [category, select] = useState(''),
    [limit, more] = useState(30)
  const results = health.filter(
    (h) => (!severity || severity === h.severity) && (!category || category === h.type),
  )
  return (
    <>
      <h1>Code health</h1>
      <div className="tools">
        <select aria-label="Severity" value={severity} onChange={(e) => filter(e.target.value)}>
          <option value="">All severities</option>
          {['High', 'Medium', 'Low'].map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
        <select aria-label="Category" value={category} onChange={(e) => select(e.target.value)}>
          <option value="">All categories</option>
          {[...new Set(health.map((h) => h.type))].map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
        {results.length} of {health.length} findings
      </div>
      <div className="split">
        <section className="panel pad">
          {!results.length && <p>No matching findings.</p>}
          {results.slice(0, limit).map((h, i) => (
            <article key={i} className="mb-4 border-b border-slate-700 pb-4">
              <span
                className="badge"
                style={{
                  color:
                    h.severity === 'High'
                      ? '#ff998e'
                      : h.severity === 'Medium'
                        ? '#ffd090'
                        : undefined,
                }}
              >
                {h.severity}
              </span>{' '}
              <strong>{h.type}</strong>
              <p>{h.reason}</p>
              <p>{h.tip}</p>
              <small>{h.confidence}</small>
              <div>
                <Link className="text-emerald-300" to={link(repo.id, 'code', h.file, h.line)}>
                  {h.file}:{h.line}
                </Link>
              </div>
            </article>
          ))}
          {results.length > limit && <button onClick={() => more(limit + 30)}>Show more</button>}
        </section>
        <section className="panel pad">
          <h2>Cyclomatic complexity</h2>
          <p>Highest branch counts per symbol</p>
          {symbols
            .toSorted((a, b) => b.complexity - a.complexity)
            .slice(0, 20)
            .map((s) => (
              <Link className="row" key={s.id} to={link(repo.id, 'code', s.file, s.line)}>
                {s.name}
                <small>{s.file}</small>
                <b className="ml-auto">{s.complexity}</b>
              </Link>
            ))}
        </section>
      </div>
    </>
  )
}
