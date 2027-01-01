# RepoDNA

**Explore the past. Understand the present. Predict the impact of change.**

When you change a shared function, which callers, tests and UI components deserve a closer look? RepoDNA turns a public JavaScript repository into a navigable dependency graph, a timeline of architectural changes and a source-linked impact report. It runs on your machine. The core analysis needs no API key.

![Repository import screen](docs/images/import.png)

## Get running

Install [Node.js 24 LTS](https://nodejs.org/en/download) with npm and [Git](https://git-scm.com/downloads). On a fresh checkout, run these commands in the repository root.

```sh
npm ci
npm run dev
```

Open **[127.0.0.1:5173](http://127.0.0.1:5173)**. The API listens on 127.0.0.1:4310. Stop both with Ctrl+C. No Docker, database, GitHub token or Gemini account is needed for a first run. Use `npm.cmd` in PowerShell if execution policy blocks npm.ps1.

1. Click **Try the demo repository** to build a local three-commit fixture. Alternatively paste `https://github.com/dhiraj2027/RepoDNA`. A user profile alone cannot be analyzed.
2. Open **Architecture**, select `lib/cart.js` and highlight cycles. Follow a reference to Monaco. Switch to functions to inspect `total`.
3. In **Impact simulator**, remove `lib/cart.js`. Follow a path to a test or component, then reset. Try changing the signature of `total` to `items, currency`.
4. In **Time machine**, open the middle commit. Select **Follow** beside `lib/format.js` to see its earlier name. Jump to that commit, compare the earliest and latest graphs, and follow `legacy.js` from the middle commit to inspect its deletion.
5. Review **Code health** and download the **Documentation** report, including a Mermaid diagram and contribution history. The AI assistant is optional.

![Cytoscape explorer with the demo cart selected](docs/images/architecture.png)

## How it works

```mermaid
flowchart LR
  UI[React + Vite] -->|REST and SSE| API[Express on loopback]
  API --> W[Bounded Node workers]
  W -->|Anonymous HTTPS| GH[Public GitHub]
  W --> G[Git object store]
  G --> A[Babel AST + scope bindings]
  A --> D[Directed graphs and findings]
  D --> API
  API --> DB[(Memory or PostgreSQL via Prisma)]
  API -->|Per-request consent| AI[Gemini]
```

The frontend combines React Router, TanStack Query, Axios, Tailwind CSS and Lucide with lazy-loaded Cytoscape, Monaco and Recharts. The server uses JavaScript ES modules, Express, Zod, Pino, worker threads, simple-git and the Git CLI. The optional assistant uses [Google's JavaScript SDK](https://ai.google.dev/gemini-api/docs/libraries).

## Configuration

Use a root `.env` based on [.env.example](.env.example). All variables are optional in memory mode. Leave credentials out of client code, Git, chat and screenshots.

| Variable                     | Default | Purpose                                                       |
| ---------------------------- | ------- | ------------------------------------------------------------- |
| DATABASE_URL                 | empty   | PostgreSQL connection for persistence                         |
| GEMINI_API_KEY, GEMINI_MODEL | empty   | Both required for AI, using a model available to your account |
| MAX_MB                       | 60      | Repository metadata and eligible source limit in MiB          |
| MAX_FILES                    | 1500    | Tracked tree entries before exclusions                        |
| MAX_FILE_KB                  | 384     | Skip larger blobs, report a warning                           |
| TIMEOUT_MS                   | 120000  | Import or snapshot budget                                     |
| HISTORY_LIMIT                | 30      | Recent first-parent commits                                   |
| RATE_LIMIT                   | 300     | Requests per minute per client                                |

**Persistence.** Without PostgreSQL, restarting clears the index. To keep analyses, install [PostgreSQL](https://www.postgresql.org/download/) and provision a dedicated empty local database. Set `DATABASE_URL` to its PostgreSQL URI with a role allowed to create tables. Run `npm run db:migrate` and restart. Prisma generation runs on install. The app caches Git objects in `.local/repos` for source and history. Use **Remove** and confirm to delete a repository and its cache. This does not modify GitHub.

**AI.** Set both Gemini variables on the backend and restart. Each question or optional documentation overview requires consent. The server sends the question, bounded metadata and up to four excerpts to Google. Charges may apply. Check generated claims against the linked evidence. No other feature calls the provider.

## Commands

| Run with npm run                  | What it does                                                                |
| --------------------------------- | --------------------------------------------------------------------------- |
| dev, dev:client, dev:server       | Start both processes or just one                                            |
| build                             | Build the client into client/dist                                           |
| db:generate, db:migrate           | Generate Prisma Client or apply committed migrations                        |
| lint, format:check, format        | Check code, check formatting or rewrite formatting                          |
| test, test:unit, test:integration | Run Vitest suites                                                           |
| test:coverage, test:e2e           | V8 coverage or Playwright                                                   |
| verify                            | Generate, lint, check formatting, run coverage, build and run browser tests |
| bench, test:live                  | Local synthetic benchmark or optional public GitHub check                   |

For Playwright, run `npx playwright install chromium` once or set `BROWSER_CHANNEL=msedge` if Edge is already installed. Playwright uses ports 5174 and 4311 so the development session can stay open. See [testing and measurements](docs/testing.md) for isolated database tests.

## Scope and measurements

The analyzer understands JS, JSX, MJS and CJS. Other allowlisted UTF-8 text, including TypeScript, is read-only. Imports, exports and calls come from syntax and lexical scope. Framework wiring, computed loads, reassignments and external consumers can escape detection. Risk is a prioritization heuristic. The graph displays up to 90 nodes at once. Use search, filters and neighborhood mode for larger projects.

On the recorded Windows run, the in-memory parser and graph took 42.2 ms for 20 synthetic modules and 161.4 ms for 500. Removal simulation took 4.4 and 4.0 ms respectively. These are individual measurements excluding network, Git history, storage and rendering. See the [measurements and review scope](docs/quality-review.md).

## Troubleshooting

- **Blank recent list after restart** is expected in memory mode. If a persistent cache was moved, use Reanalyze.
- **Import fails** if Git is missing, the URL is private or redirected, GitHub throttles requests, or a limit is exceeded. Check the exact public HTTPS URL and try the local demo.
- **Database errors** usually mean the server cannot reach the configured database or migrations have not run. Check `npm run db:migrate` against your dedicated database.
- **Ports in use** require stopping the other local instance. Check [API health](http://127.0.0.1:4310/api/v1/health).
- **Large bundle warning** comes from lazy-loaded Monaco. Opening the editor incurs a larger first load.

## Engineering notes

Read the [architecture](docs/architecture.md), [algorithms](docs/algorithms.md), [API](docs/api.md), [QA review](docs/quality-review.md), [verification instructions](docs/testing.md), [interview guide](docs/interview-guide.md) and [phase log](PROJECT_STATUS.md).

This is a local, single-user tool. Do not publish the dev server. Future improvements include package export maps, finer incremental parsing across refreshes, better JSX and runtime dispatch modeling, and streaming very large graph neighborhoods.
