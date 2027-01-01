import { createRoot } from 'react-dom/client'
import {
  BrowserRouter,
  Routes,
  Route,
  Link,
  useParams,
  useNavigate,
  NavLink,
} from 'react-router-dom'
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query'
import { lazy, Suspense, useState } from 'react'
import {
  Zap,
  History,
  Activity,
  Sparkles,
  NotebookText,
  Dna,
  LayoutDashboard,
  Network,
  CodeXml,
  GitBranch,
  ArrowLeft,
  RefreshCw,
  Trash2,
  BookOpen,
} from 'lucide-react'
import { api, link, title, useData } from './api'
import Home from './Home'
import Overview from './Overview'
import './style.css'
const pages = [
  ['overview', 'Overview', LayoutDashboard, Overview],
  ['graph', 'Architecture', Network, lazy(() => import('./Explorer'))],
  ['code', 'Code explorer', CodeXml, lazy(() => import('./Code'))],
  ['impact', 'Impact simulator', Zap, lazy(() => import('./Impact'))],
  ['history', 'Time machine', History, lazy(() => import('./Timeline'))],
  ['health', 'Code health', Activity, lazy(() => import('./Health'))],
  ['assistant', 'AI assistant', Sparkles, lazy(() => import('./Assistant'))],
  ['docs', 'Documentation', NotebookText, lazy(() => import('./Docs'))],
]
function Workspace() {
  const { id, page = 'overview' } = useParams()
  const navigate = useNavigate(),
    client = useQueryClient()
  const { data: repo, error } = useData('/' + id)
  const [failure, setFailure] = useState('')
  if (error)
    return (
      <main id="content" tabIndex={-1}>
        <p role="alert">
          {error.message} <Link to="/">Home</Link>
        </p>
      </main>
    )
  if (!repo)
    return (
      <main id="content" tabIndex={-1}>
        <p className="loading" role="status">
          Loading analysis…
        </p>
      </main>
    )
  const [key, label, , Page] = pages.find(([k]) => page === k) || pages[0]
  async function remove() {
    if (!confirm('Delete local analysis and cached source for ' + title(repo.url) + '?')) return
    try {
      await api.delete('/' + id, { data: { confirm: repo.url } })
      client.clear()
      navigate('/')
    } catch (e) {
      setFailure(e.message)
    }
  }
  return (
    <div className="workspace">
      <aside>
        <Link to="/">
          <ArrowLeft /> Repositories
        </Link>
        <nav>
          {pages.map(([slug, text, Icon]) => (
            <NavLink key={slug} to={link(id, slug)} className={key === slug ? 'active' : ''}>
              <Icon />
              {text}
            </NavLink>
          ))}
        </nav>
        <button onClick={() => navigate('/', { state: { refresh: repo.url } })}>
          <RefreshCw />
          Reanalyze
        </button>
        <button onClick={remove}>
          <Trash2 />
          Remove
        </button>
      </aside>
      <main id="content" tabIndex={-1}>
        <div className="crumb">
          <span>{title(repo.url)}</span> / {label}
          <small className="ml-auto flex items-center gap-2">
            <GitBranch />
            {repo.branch} · {repo.revision.slice(0, 7)}
          </small>
        </div>
        {failure && <p role="alert">{failure}</p>}
        {repo.analysis.warnings.length > 0 && (
          <details className="warn">
            <summary>{repo.analysis.warnings.length} analysis warnings</summary>
            {repo.analysis.warnings.map((w) => (
              <p key={w}>{w}</p>
            ))}
          </details>
        )}
        <Suspense fallback={<p className="loading">Loading {label}…</p>}>
          <Page key={id + key} repo={repo} {...repo.analysis} />
        </Suspense>
      </main>
    </div>
  )
}
function App() {
  return (
    <>
      <header>
        <a className="skip" href="#content">
          Skip to content
        </a>
        <Link className="brand" to="/">
          <Dna />
          RepoDNA
        </Link>
        <span className="status">
          <i /> Local workspace
        </span>
        <a
          className="help"
          href="https://github.com/dhiraj2027/RepoDNA#readme"
          target="_blank"
          rel="noreferrer"
        >
          <BookOpen />
          Guide
        </a>
      </header>
      <Routes>
        <Route path="/repo/:id/:page?" element={<Workspace />} />
        <Route path="*" element={<Home />} />
      </Routes>
    </>
  )
}
createRoot(document.querySelector('#root')).render(
  <QueryClientProvider client={new QueryClient()}>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </QueryClientProvider>,
)
