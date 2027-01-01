import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, Link } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import {
  ArrowRight,
  ArrowUpRight,
  History,
  FolderGit2,
  GitBranch,
  LoaderCircle,
  Globe,
  Box,
  Link2,
  Layers3,
  Code2,
  Network,
} from 'lucide-react'
import { api, useData, title, link } from './api'
function Layers() {
  return (
    <svg className="layers" aria-hidden="true" viewBox="0 0 480 390">
      <defs>
        <pattern id="dots" width="20" height="20" x="0" y="0" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="1" fill="#759d9a" opacity=".44" />
        </pattern>
        <linearGradient id="plane" x1="0" y1="0" x2=".8" y2="1">
          <stop stopColor="#154039" />
          <stop offset="1" stopColor="#0c1a1c" />
        </linearGradient>
        <linearGradient id="edge">
          <stop stopColor="#205949" />
          <stop offset=".5" stopColor="#63f4c0" />
          <stop offset="1" stopColor="#397a68" />
        </linearGradient>
        <radialGradient id="aura">
          <stop stopColor="#09edaa" stopOpacity=".13" />
          <stop offset="1" stopColor="#09edaa" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="480" height="390" fill="url(#dots)" />
      <ellipse cx="245" cy="200" rx="244" ry="190" fill="url(#aura)" />
      <g fill="none" stroke="#457e70" strokeDasharray="4 6">
        <path d="M60 184l180 -98 180 98v91l-180 98-180-98zM240 20v350M40 245l400 -218M40 27l400 218M60 184l180 98 180-98" />
      </g>
      {[2, 1, 0].map((level) => (
        <g
          key={level}
          transform={'translate(240 ' + (125 + level * 62) + ')'}
          opacity={1 - level * 0.19}
        >
          <path d="M-147 0v9L0 89 147 9V0" fill="#102925" stroke="url(#edge)" />
          <path
            d="M-147 0L0 -80 147 0 0 80Z"
            fill="url(#plane)"
            stroke="url(#edge)"
            strokeWidth="1.6"
          />
          <g
            transform="matrix(1 .545 -1 .545 0 -80)"
            stroke="#64d9b0"
            strokeWidth=".6"
            opacity=".32"
          >
            {[18, 36, 54, 72, 90, 108, 126].map((v) => (
              <path key={v} d={'M' + v + ' 0v147M0 ' + v + 'h147'} />
            ))}
          </g>
          <path
            d="M-105 0L-52 29 0 0 52 29 105 0M0 0L52-29M0 0L-52-29"
            fill="none"
            stroke="#62f5c3"
            strokeWidth="2"
          />
          {[
            [-105, 0],
            [-52, 29],
            [0, 0],
            [52, 29],
            [105, 0],
            [52, -29],
            [-52, -29],
          ].map(([x, y], i) => (
            <g
              key={i}
              transform={'translate(' + x + ' ' + y + ') scale(' + (i === 2 ? 1.6 : 1) + ')'}
            >
              <path d="M-10 0v9l10 6 10-6V0" fill="#1a976f" stroke="#58ecb6" />
              <path d="M-10 0l10-6 10 6-10 6z" fill="#98ffdb" />
            </g>
          ))}
        </g>
      ))}
      {[
        [60, 184],
        [240, 20],
        [420, 275],
        [420, 184],
        [60, 275],
        [240, 373],
      ].map(([x, y]) => (
        <circle key={x + '-' + y} cx={x} cy={y} r="3" fill="#5ce2b0" />
      ))}
    </svg>
  )
}
export default function Home() {
  const navigate = useNavigate(),
    location = useLocation(),
    client = useQueryClient()
  const [page, setPage] = useState(1),
    [url, setUrl] = useState(location.state?.refresh || ''),
    [job, setJob] = useState(),
    [error, setError] = useState('')
  const mounted = useRef(false)
  const recent = useData('?page=' + page)
  const jobId = job?.id
  useEffect(() => {
    mounted.current = true
    if (location.state?.refresh) {
      navigate('/', { replace: true, state: null })
      start(location.state.refresh)
    } else {
      const id = sessionStorage.getItem('repodna.import')
      if (id) setJob({ id, stage: 'Reconnecting…' })
    }
    return () => {
      mounted.current = false
    }
  }, [])
  useEffect(() => {
    if (!jobId) return
    const events = new EventSource('/api/v1/repositories/' + jobId + '/progress')
    let stopped = false,
      poll
    function update(data) {
      if (stopped) return
      if (data.state === 'running') {
        setJob(data)
        return
      }
      events.close()
      sessionStorage.removeItem('repodna.import')
      setJob(null)
      if (data.state === 'ready') {
        client.clear()
        navigate(link(jobId, 'overview'), { replace: true })
      } else setError(data.stage || 'Progress unavailable. Check recent repositories.')
    }
    // A reload can close EventSource before the next page reads the job ID.
    // Only clear it after the API confirms completion or expiry.
    async function checkStatus() {
      try {
        const status = await api.get('/' + jobId + '/status')
        update(status)
        if (!stopped && status.state === 'running') poll = setTimeout(checkStatus, 1000)
      } catch {
        if (stopped) return
        setJob(null)
        setError('Progress unavailable. Reload to reconnect.')
      }
    }
    events.onmessage = (e) => update(JSON.parse(e.data))
    events.onerror = () => {
      if (stopped) return
      setJob({ id: jobId, stage: 'Reconnecting…' })
      if (events.readyState === EventSource.CLOSED) checkStatus()
    }
    return () => {
      stopped = true
      clearTimeout(poll)
      events.close()
    }
  }, [jobId])
  async function start(value) {
    setError('')
    if (value !== 'demo' && !/^https:\/\/github\.com\/[\w-]+\/[\w.-]+\/?$/i.test(value)) {
      setError('Enter a public GitHub URL with both owner and repository name.')
      return
    }
    setJob({ stage: 'Validating repository' })
    try {
      const run = await api.post('', { url: value })
      sessionStorage.setItem('repodna.import', run.id)
      if (mounted.current) setJob(run)
    } catch (e) {
      setError(e.message)
      setJob(null)
    }
  }
  return (
    <main id="content" tabIndex={-1} className="home">
      <section className="hero">
        <Layers />
        <div className="hero-copy">
          <div className="eyebrow">
            <span />
            Repository analysis
          </div>
          <h1>
            Explore a codebase<span>.</span>
          </h1>
          <p>
            Explore the past. Understand the present.
            <br />
            Predict the impact of change.
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              start(url.trim())
            }}
          >
            <div className="url">
              <Link2 />
              <input
                aria-label="Public GitHub repository URL"
                value={url}
                disabled={!!job}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://github.com/owner/repository"
              />
            </div>
            <button className="primary" disabled={!!job}>
              {job ? (
                <LoaderCircle className="animate-spin" />
              ) : (
                <>
                  Analyze <ArrowRight />
                </>
              )}
            </button>
          </form>
          {error && <p role="alert">{error}</p>}
          {job ? (
            <div className="flex items-center gap-3" role="status">
              {job.stage}
              <button
                disabled={!job.id}
                onClick={() => api.post('/' + job.id + '/cancel').catch((e) => setError(e.message))}
              >
                Cancel
              </button>
            </div>
          ) : (
            <div className="hint">
              <Globe />
              Public repositories <b>·</b> JS, JSX, MJS, CJS
            </div>
          )}
        </div>
      </section>
      <section>
        <div className="section-title">
          <History />
          Recent repositories
        </div>
        {recent.error && <p role="alert">{recent.error.message}</p>}
        {recent.isLoading && <p className="loading">Loading repositories…</p>}
        <div className="panel recents">
          {recent.data?.items.map((row) => (
            <Link className="row" key={row.id} to={link(row.id, 'overview')}>
              <FolderGit2 />
              <strong>{title(row.url)}</strong>
              <small className="ml-auto">
                {row.branch} · {row.revision.slice(0, 7)}
              </small>
              <ArrowRight />
            </Link>
          ))}
          {!recent.data?.items.some((r) => r.url === 'demo') && (
            <button className="row sample" disabled={!!job} onClick={() => start('demo')}>
              <Box />
              <span>
                <strong>Try the demo repository</strong>
                <small>Explore Orbit Store, a local React storefront</small>
              </span>
              <span className="ml-auto badge">Local demo</span>
              <ArrowUpRight />
            </button>
          )}
        </div>
        {recent.data?.total > 20 && (
          <div className="tools">
            <button disabled={page === 1} onClick={() => setPage(page - 1)}>
              Previous
            </button>
            <button disabled={page * 20 >= recent.data.total} onClick={() => setPage(page + 1)}>
              Next
            </button>
          </div>
        )}
      </section>
      <div className="features">
        {[
          [Network, 'Architecture', 'Trace imports and calls'],
          [Layers3, 'Change impact', 'Follow affected paths'],
          [GitBranch, 'Time machine', 'Compare Git revisions'],
          [Code2, 'Code health', 'Find structural issues'],
        ].map(([Icon, name, text]) => (
          <div key={name}>
            <Icon />
            <div>
              <strong>{name}</strong>
              <small>{text}</small>
            </div>
          </div>
        ))}
      </div>
    </main>
  )
}
