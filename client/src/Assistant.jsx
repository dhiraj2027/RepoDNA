import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation } from '@tanstack/react-query'
import { api, link, useData } from './api'
export function Answer({ id, result }) {
  return (
    <article className="panel pad my-4">
      <h3>Gemini explanation · verify against source</h3>
      <p className="whitespace-pre-wrap">{result.answer}</p>
      <div className="tools citations">
        {result.references.map((r) => (
          <Link key={r.ref} to={link(id, 'code', r.path, r.line)}>
            [{r.ref}] {r.path}:{r.line}
          </Link>
        ))}
      </div>
    </article>
  )
}
export default function Assistant({ repo }) {
  const path = '/' + repo.id + '/assistant'
  const status = useData(path)
  const [question, ask] = useState(''),
    [consent, allow] = useState(false),
    [messages, save] = useState([])
  const query = useMutation({
    mutationFn: (body) => api.post(path, body),
    onSuccess: (answer, body) => {
      save([...messages, { answer, question: body.question }])
      ask('')
    },
  })
  return (
    <>
      <h1>AI assistant</h1>
      {status.error ? (
        <p role="alert">{status.error.message}</p>
      ) : !status.data ? (
        <p>Checking Gemini…</p>
      ) : status.data.configured ? (
        <span className="badge">Gemini configured</span>
      ) : (
        <p>
          Gemini is not configured. Set GEMINI_API_KEY and GEMINI_MODEL in the server environment
          and restart. Local analysis remains available.
        </p>
      )}
      {messages.map((m, i) => (
        <div key={i}>
          <h3>{m.question}</h3>
          <Answer id={repo.id} result={m.answer} />
        </div>
      ))}
      <div className="tools">
        {[
          'Explain this repository',
          'Where should I start reading?',
          'Which modules depend on ' + repo.analysis.files[0].path + '?',
        ].map((q) => (
          <button
            key={q}
            disabled={query.isPending}
            onClick={() => {
              ask(q)
              allow(false)
            }}
          >
            {q}
          </button>
        ))}
      </div>
      <form
        className="panel pad flex-col items-start!"
        onSubmit={(e) => {
          e.preventDefault()
          query.mutate({ question, consent })
          allow(false)
        }}
      >
        <input
          aria-label="Question"
          required
          className="w-full"
          placeholder="Ask about a function or file"
          maxLength={800}
          value={question}
          disabled={query.isPending}
          onChange={(e) => {
            ask(e.target.value)
            allow(false)
          }}
        />
        <label>
          <input
            type="checkbox"
            disabled={!status.data?.configured || query.isPending}
            checked={consent}
            onChange={(e) => allow(e.target.checked)}
          />{' '}
          Send this question, metadata and up to four source snippets to Google Gemini. API charges
          may apply.
        </label>
        <button
          className="primary"
          disabled={!question.trim() || !consent || !status.data?.configured || query.isPending}
        >
          {query.isPending ? 'Thinking…' : 'Ask Gemini'}
        </button>
      </form>
      {query.error && <p role="alert">{query.error.message}</p>}
    </>
  )
}
