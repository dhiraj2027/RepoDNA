import { isUtf8 } from 'node:buffer'
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { z } from 'zod'
export const urlSchema = z
  .string()
  .max(180)
  .regex(/^https:\/\/github\.com\/[a-z0-9][a-z0-9-]{0,38}\/[a-z0-9_.-]{1,104}\/?$/i)
  .transform((s) =>
    s
      .replace(/\/$/, '')
      .replace(/\.git$/i, '')
      .toLowerCase(),
  )
  .refine((s) => !/^\.*$/.test(s.split('/').pop()))
const limit = (key, n) =>
  z.coerce
    .number()
    .int()
    .positive()
    .parse(process.env[key] || n)
export const limits = {
  bytes: limit('MAX_MB', 60) * 1048576,
  files: limit('MAX_FILES', 1500),
  file: limit('MAX_FILE_KB', 384) * 1024,
  ms: limit('TIMEOUT_MS', 120000),
  history: limit('HISTORY_LIMIT', 30),
}
export const gitEnv = {
  PATH: process.env.PATH,
  SystemRoot: process.env.SystemRoot,
  TEMP: process.env.TEMP,
  TMP: process.env.TMP,
  GIT_CONFIG_GLOBAL: process.platform === 'win32' ? 'NUL' : '/dev/null',
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_TERMINAL_PROMPT: '0',
  GIT_ALLOW_PROTOCOL: 'https',
}
export const gitOptions = [
  '-c',
  'core.longpaths=true',
  '-c',
  'core.hooksPath=/dev/null',
  '-c',
  'http.followRedirects=false',
  '-c',
  'credential.helper=',
]
export function git(cwd, args, input, extraEnv) {
  return execFileSync('git', [...gitOptions, ...args], {
    cwd,
    env: { ...gitEnv, ...extraEnv },
    windowsHide: true,
    timeout: limits.ms,
    input,
    maxBuffer: limits.bytes + 1048576,
    stdio: ['pipe', 'pipe', 'pipe'],
  })
}
export function fail(message) {
  throw Object.assign(new Error(message), { safe: message })
}
export async function retrieve(dir, url, signal) {
  const name = url.split('/').slice(-2).join('/')
  const response = await fetch('https://api.github.com/repos/' + name, {
    redirect: 'error',
    signal: signal
      ? AbortSignal.any([signal, AbortSignal.timeout(20000)])
      : AbortSignal.timeout(20000),
  })
  if (response.status === 403 || response.status === 429)
    fail('GitHub request limit reached. Try again later.')
  if (!response.ok) fail('Public repository unavailable. Check owner and name.')
  const meta = await response.json()
  if (meta.private || meta.full_name.toLowerCase() !== name)
    fail('Only public GitHub repositories are supported.')
  if (meta.size * 1024 > limits.bytes) fail('Repository size limit exceeded.')
  return { branch: meta.default_branch, description: meta.description || '' }
}
export const supports = (p) => /\.(?:jsx?|mjs|cjs)$/i.test(p)
export function scan(dir, revision, bounds = limits, { historical = false } = {}) {
  const entries = git(dir, ['ls-tree', '-rlz', revision]).toString().split('\0').filter(Boolean)
  if (entries.length > bounds.files) fail('Tracked file count limit exceeded.')
  const files = [],
    warnings = []
  let total = 0
  for (const entry of entries) {
    const [header, path, ...extra] = entry.split('\t')
    const [mode, , oid, length] = header.split(/\s+/)
    if (
      !/^100/.test(mode) ||
      !path ||
      extra.length ||
      /[\p{Cc}\\�]/u.test(path) ||
      /(^|\/)(node_modules|dist|build|coverage|\.git|generated|vendor|\.next|out)(\/|$)|\.(min|bundle|generated)\.|(^|\/)(package-lock|npm-shrinkwrap)\.json$/i.test(
        path,
      )
    )
      continue
    if (!supports(path) && !/\.(md|json|css|html|txt|ts|tsx|ya?ml|vue|py|go|rs|java)$/i.test(path))
      continue
    if (+length > bounds.file) {
      warnings.push(path + ' exceeds file size limit')
      continue
    }
    total += +length
    if (total > bounds.bytes) fail('Source size limit exceeded.')
    files.push({ path, oid, size: +length, supported: supports(path) })
  }
  if (historical && !files.length) return { files, texts: {}, warnings }
  if (!files.length)
    fail(entries.length ? 'No supported files within limits.' : 'Empty repository.')
  // Read known Git object IDs without ever creating a checkout.
  const batch = git(dir, ['cat-file', '--batch'], files.map((f) => f.oid + '\n').join(''))
  let offset = 0
  const texts = {}
  for (const f of files) {
    const start = batch.indexOf(10, offset) + 1
    const data = batch.subarray(start, start + f.size)
    offset = start + f.size + 1
    if (data.includes(0) || !isUtf8(data)) continue
    const text = data.toString()
    texts[f.path] = text
    f.lines = text.split(/\r\n?|\n|\u2028|\u2029/u).length
  }
  const valid = files.filter((f) => f.lines)
  if (!historical && !valid.some((f) => f.supported)) fail('No supported JavaScript source found.')
  return { files: valid, texts, warnings }
}
export function fixture(dir) {
  git(dir, ['init', '-b', 'main'])
  const save = (path, text) => {
    mkdirSync(dirname(join(dir, path)), { recursive: true })
    writeFileSync(join(dir, path), text)
  }
  let day = 0
  const commit = (title, name) => {
    const timestamp = '2025-04-0' + ++day + 'T12:00:00Z'
    git(dir, ['add', '--all'])
    git(
      dir,
      ['-c', 'user.name=' + name, '-c', 'user.email=demo@example.invalid', 'commit', '-m', title],
      undefined,
      { GIT_AUTHOR_DATE: timestamp, GIT_COMMITTER_DATE: timestamp },
    )
  }
  save(
    'lib/money.js',
    'export const currency = "USD"\nexport function format(value) {\n  return currency + " " + value.toFixed(2)\n}\n',
  )
  save('legacy.js', 'export default false')
  commit('Introduce currency formatting', 'Alex Lee')
  git(dir, ['mv', 'lib/money.js', 'lib/format.js'])
  git(dir, ['rm', 'legacy.js'])
  save(
    'lib/cart.js',
    `import { format } from './format'
import { tax } from './tax'
export const subtotal = items => items.reduce((n, item) => n + item.price, 0)
export function total(items) {
  const value = subtotal(items)
  return format(value + tax(value))
}`,
  )
  save(
    'lib/tax.js',
    `import { subtotal } from './cart'
export const tax = amount => amount * 0.1
export function estimate(items) { return tax(subtotal(items)) }`,
  )
  commit('Add cart totals and tax estimates', 'Sam Rao')
  save(
    'ui/Cart.jsx',
    `import {total} from '../lib/cart'
export default function Cart({items}) {
  return <strong>{total(items)}</strong>
}`,
  )
  save(
    'ui/App.jsx',
    `import Cart from './Cart'
import { useState, useMemo } from 'react'
export function App() {
  const [items] = useState([])
  return <Cart items={items} />
}`,
  )
  save(
    'main.jsx',
    `import {App} from './ui/App'
import {createRoot} from 'react-dom/client'
createRoot(document.body).render(<App />)`,
  )
  save(
    'tests/cart.test.js',
    `import {total} from '../lib/cart'
export function check(){return total([])}`,
  )
  save('lib/index.js', "export {total} from './cart'")
  save('config.cjs', 'module.exports = {theme:"dark"}')
  save('README.md', '# Orbit Store')
  commit('Render cart and introduce a smoke test', 'Alex Lee')
  return {
    branch: 'main',
    description: 'Orbit Store • A local React storefront with a cart, tax calculator and tests.',
  }
}
