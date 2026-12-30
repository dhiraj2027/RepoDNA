import { parentPort, workerData } from 'node:worker_threads'
import { analyze } from '../parser/analyze.js'
import { insights } from '../insights.js'
import { history } from '../history.js'
import { spawn } from 'node:child_process'
import { fixture, retrieve, scan, git, gitEnv, gitOptions, limits, fail } from './git.js'
const { dir, url, previous } = workerData
const controller = new AbortController()
parentPort.once('message', () => controller.abort())
const progress = (stage) => parentPort.postMessage({ stage })
async function clone() {
  const proc = spawn(
    'git',
    [
      ...gitOptions,
      'clone',
      '--bare',
      '--single-branch',
      '--depth=' + (limits.history + 1),
      '--no-recurse-submodules',
      '--',
      url,
      dir,
    ],
    { env: gitEnv, stdio: 'ignore', windowsHide: true, timeout: limits.ms },
  )
  controller.signal.addEventListener('abort', () => proc.kill(), { once: true })
  await new Promise((resolve, reject) => {
    proc.on('error', reject)
    proc.on('close', (code) => (code ? reject(new Error('Clone failed')) : resolve()))
  })
}
async function run() {
  progress('Retrieving repository')
  const meta = url === 'demo' ? fixture(dir) : await retrieve(dir, url, controller.signal)
  controller.signal.throwIfAborted()
  if (url !== 'demo') await clone()
  controller.signal.throwIfAborted()
  let revision
  try {
    revision = git(dir, ['rev-parse', '--verify', 'HEAD']).toString().trim()
  } catch {
    fail('Empty repository.')
  }
  if (previous === revision) return { cached: true, revision, ...meta }
  progress('Scanning files')
  const analysis = analyze(scan(dir, revision), progress)
  progress('Analyzing Git history')
  analysis.history = await history(dir)
  progress('Calculating metrics')
  Object.assign(analysis, insights(analysis))
  return { ...meta, revision, analysis }
}
try {
  parentPort.postMessage({ result: await run() })
} catch (error) {
  parentPort.postMessage({
    error: error.safe || 'Could not read repository. Check connectivity and Git installation.',
  })
}
parentPort.close()
