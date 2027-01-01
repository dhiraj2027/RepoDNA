import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Tooltip } from 'recharts'
import { useMutation } from '@tanstack/react-query'
import { api, useData } from './api'
import { Answer } from './Assistant'
import './print.css'
export default function Docs({ repo, history, contributors, concentration }) {
  const path = '/' + repo.id
  const docs = useData(path + '/documentation'),
    status = useData(path + '/assistant')
  const enhance = useMutation({
    mutationFn: () =>
      api.post(path + '/assistant', {
        question: 'Explain onboarding and architecture for the project documentation.',
        consent: true,
      }),
  })
  const markdown =
    (docs.data?.markdown || '') +
    (enhance.data
      ? '\n\n## Gemini overview (verify independently)\n' +
        enhance.data.answer
          .split('\n')
          .map((line) => '    ' + line)
          .join('\n') +
        '\n\n### Source references\n\n' +
        enhance.data.references
          .map((r) => '    [' + r.ref + '] ' + r.path + ':' + r.line)
          .join('\n')
      : '')
  function download() {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([markdown], { type: 'text/markdown' }))
    a.download = 'RepoDNA.md'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1500)
  }
  const commits = history.commits
    .toReversed()
    .map((c) => ({ hash: c.hash.slice(0, 7), author: c.author, files: c.files.length }))
  return (
    <>
      <h1>Documentation & insights</h1>
      <div className="tools">
        <button disabled={!docs.data} className="primary" onClick={download}>
          Download Markdown
        </button>
        <button disabled={!docs.data} onClick={() => window.print()}>
          Print / PDF
        </button>
        {status.data?.configured && (
          <button
            disabled={enhance.isPending}
            onClick={() => {
              if (
                confirm(
                  'Send metadata and up to four source snippets to Google Gemini for an overview? Charges may apply.',
                )
              )
                enhance.mutate()
            }}
          >
            {enhance.isPending ? 'Generating…' : 'Add Gemini overview'}
          </button>
        )}
      </div>
      {enhance.error && <p role="alert">{enhance.error.message}</p>}
      {enhance.data && <Answer id={repo.id} result={enhance.data} />}
      <section className="panel pad">
        <h2>Contribution timeline</h2>
        <p>
          Files changed per commit · {commits.length} first-parent commits{' '}
          {history.limited ? '(limited history)' : ''}. Counts describe activity, not individual
          productivity.
        </p>
        <ResponsiveContainer width="100%" height={180}>
          <BarChart data={commits}>
            <XAxis dataKey="hash" fontSize={11} />
            <YAxis allowDecimals={false} />
            <Tooltip
              contentStyle={{ background: '#111a22' }}
              labelFormatter={(v, p) => v + ' · ' + (p[0]?.payload.author || '')}
            />
            <Bar dataKey="files" fill="#58cca1" maxBarSize={48} />
          </BarChart>
        </ResponsiveContainer>
        <h3>Module concentration</h3>
        {concentration.map((m) => (
          <p key={m.folder}>
            {m.folder} · {m.name} accounts for {m.share}% of touches{' '}
            {m.share >= 75 ? '· concentrated' : ''}
          </p>
        ))}
        {contributors.map((c) => (
          <div key={c.name}>
            <h3>
              {c.name} · {c.count} commits
            </h3>
            <p>Latest · {c.recent}</p>
            <p>Frequent paths · {c.files.map(([k, v]) => k + ' (' + v + ')').join(', ')}</p>
            <small>{c.modules.map(([k, v]) => k + ' × ' + v).join(' · ')}</small>
          </div>
        ))}
      </section>
      {docs.error ? (
        <p role="alert">{docs.error.message}</p>
      ) : (
        <pre className="panel pad mt-4 whitespace-pre-wrap wrap-anywhere">
          {docs.data?.markdown || 'Generating documentation…'}
        </pre>
      )}
    </>
  )
}
