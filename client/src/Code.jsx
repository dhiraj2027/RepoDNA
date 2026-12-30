import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import * as monaco from 'monaco-editor/editor/editor.api.js'
import 'monaco-editor/languages/definitions/javascript/register.js'
import EditorWorker from 'monaco-editor/editor/editor.worker.js?worker'
import { link, useData } from './api'
import { Files, References } from './Files'
self.MonacoEnvironment = { getWorker: () => new EditorWorker() }
function Viewer({ text, line, end, file }) {
  const host = useRef(),
    ref = useRef()
  const [message, set] = useState('')
  useEffect(() => {
    const editor = monaco.editor.create(host.current, {
      value: text,
      language: file.supported ? 'javascript' : 'plaintext',
      theme: 'vs-dark',
      readOnly: true,
      automaticLayout: true,
      minimap: { enabled: false },
      fontSize: 14,
      scrollBeyondLastLine: false,
      links: false,
    })
    ref.current = editor
    return () => {
      const model = editor.getModel()
      editor.dispose()
      model.dispose()
    }
  }, [text, file])
  useEffect(() => {
    ref.current.setPosition({ lineNumber: line, column: 1 })
    ref.current.revealLineInCenter(line)
    const marks = ref.current.createDecorationsCollection([
      {
        range: new monaco.Range(line, 1, end, 1),
        options: { isWholeLine: true, className: 'highlight' },
      },
    ])
    return () => marks.clear()
  }, [line, end, text, file])
  async function copy() {
    const value = ref.current.getModel().getValueInRange(ref.current.getSelection())
    if (!value) return set('Select code first')
    try {
      await navigator.clipboard.writeText(value)
      set('Copied')
    } catch {
      set('Copy blocked by browser')
    }
  }
  return (
    <>
      <div className="tools">
        <button onClick={copy}>Copy selection</button>
        {message}
      </div>
      <div className="editor" ref={host} />
    </>
  )
}
export default function Code({ repo, files, graph, symbols }) {
  const [query, setQuery] = useSearchParams(),
    [tabs, setTabs] = useState([])
  const file = files.find((f) => f.path === query.get('node')) || files[0]
  const line = Math.min(file.lines, Math.max(1, parseInt(query.get('line')) || 1))
  const symbol =
    file.symbols?.find((s) => s.id === query.get('symbol') && s.line === line) ??
    file.symbols?.find((s) => s.line === line)
  const select = (id) => {
    const n = graph.nodes.find((n) => n.id === id)
    if (n?.file)
      setQuery({ node: n.file, line: n.line, ...(n.type === 'file' ? {} : { symbol: n.id }) })
  }
  const { data, error } = useData('/' + repo.id + '/source?path=' + encodeURIComponent(file.path))
  useEffect(() => {
    setTabs((t) => (t.includes(file.path) ? t : [...t, file.path].slice(-8)))
  }, [file.path])
  return (
    <div className="explorer">
      <Files
        nodes={[...graph.nodes.filter((n) => n.type === 'file'), ...symbols]}
        selected={symbol?.id || file.path}
        onSelect={select}
      />
      <section className="panel grow min-w-0">
        <div className="tools">
          {tabs.map((t) => (
            <button key={t} className={t === file.path ? 'active' : ''} onClick={() => select(t)}>
              {t}
            </button>
          ))}
        </div>
        <div className="tools">
          <select
            aria-label="Jump to function"
            value={symbol?.id || ''}
            onChange={(e) => select(e.target.value || file.path)}
          >
            <option value="">Top of file</option>
            {file.symbols?.map((s) => (
              <option value={s.id} key={s.id}>
                {s.name} · L{s.line}
              </option>
            ))}
          </select>
          <Link to={link(repo.id, 'graph', symbol?.id || file.path)}>Open graph</Link>
          <Link to={link(repo.id, 'impact', file.path)}>Simulate impact</Link>
        </div>
        {error ? (
          <p role="alert">{error.message}</p>
        ) : data ? (
          <Viewer
            key={file.path}
            text={data.text}
            file={file}
            line={line}
            end={symbol?.end || line}
          />
        ) : (
          <p>Loading source…</p>
        )}
      </section>
      <section className="panel pad inspector">
        <References
          repo={repo}
          node={graph.nodes.find((n) => n.id === (symbol?.id || file.path))}
        />
      </section>
    </div>
  )
}
