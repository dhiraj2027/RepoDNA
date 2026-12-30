import { simpleGit } from 'simple-git'
import { gitEnv, git, limits, fail } from './repository/git.js'
export async function history(dir, limit = limits.history) {
  const client = simpleGit({
    baseDir: dir,
    allowEnvironment: Object.keys(gitEnv),
    config: ['core.longpaths=true'],
    timeout: { block: limits.ms },
  }).env(gitEnv)
  const log = await client.raw([
    'log',
    '--first-parent',
    '--max-count=' + (limit + 1),
    '--format=%H%x00%an%x00%aI%x00%s',
    'HEAD',
  ])
  const rows = log.trimEnd().split('\n')
  const commits = []
  let changes = 0
  for (const row of rows.slice(0, limit)) {
    const [hash, author, date, ...subject] = row.split('\0')
    if (!/^[a-f0-9]{40,64}$/.test(hash)) fail('Invalid Git metadata')
    const args = [
      'diff-tree',
      '--root',
      '--first-parent',
      '--diff-merges=first-parent',
      '--no-commit-id',
      '--no-ext-diff',
      '--no-textconv',
      '-r',
      '-M',
      '-z',
    ]
    const tokens = git(dir, [...args, '--name-status', hash])
      .toString()
      .split('\0')
    const files = []
    for (let i = 0; tokens[i];) {
      const status = tokens[i++][0],
        oldPath = status === 'R' ? tokens[i++] : undefined
      files.push({ status, oldPath, path: tokens[i++] })
    }
    changes += files.length
    if (changes > limits.files * 5) fail('History change limit reached. Reduce HISTORY_LIMIT.')
    let insertions = 0,
      deletions = 0
    const stats = git(dir, [...args, '--numstat', hash])
      .toString()
      .split('\0')
    for (let i = 0; stats[i]; i++) {
      const [plus, minus, path] = stats[i].split('\t')
      if (path === '') i += 2
      insertions += Number(plus) || 0
      deletions += Number(minus) || 0
    }
    commits.push({
      hash,
      author,
      date,
      message: subject.join(' ').slice(0, 500),
      files,
      insertions,
      deletions,
    })
  }
  return { commits, limited: rows.length > limit }
}
