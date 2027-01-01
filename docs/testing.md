# Verification report

## Reproduce locally

Use Node 24, Git and npm. Run `npm ci`. Leave ports 5174 and 4311 free for Playwright. Use `npx playwright install chromium` once, or in PowerShell run `$env:BROWSER_CHANNEL = 'msedge'` to reuse installed Edge. `npm run verify` generates the ORM client, lints, checks formatting, collects Vitest coverage, builds and runs Playwright against local development servers. Playwright starts an in-memory API with Gemini disabled.

The PostgreSQL test requires a dedicated empty local database with a name ending in `_test`. Use separate process environment variables `DATABASE_URL` and `TEST_DATABASE_URL` pointing to that disposable database. Run `npm run db:migrate` first. Never target application data. Without TEST_DATABASE_URL the optional database test is skipped. The CI workflow provisions a fresh isolated PostgreSQL service.

## Independent review

See the [engineering quality report](quality-review.md) for the latest results, regressions, commit history and limitations.

## Original delivery run at 4b7dbde

Windows, Node 24.24.0, Git 2.46.0, PostgreSQL 17.12 and headless Edge. Results are local observations. GitHub Actions runs separately.

| Status  | Check                                                                                                                                                |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| PASSED  | Clean npm ci, Prisma generation and migration, npm audit with zero reported vulnerabilities                                                          |
| PASSED  | 22 unit and 11 integration tests, including isolated PostgreSQL uniqueness and referential integrity                                                 |
| PASSED  | Five Playwright cases, one end-to-end workflow and four layout checks across all nine pages                                                          |
| PASSED  | 375, 768, 1024 and 1440 CSS pixels, navigation width and document overflow checks                                                                    |
| PASSED  | Additional manual script imported demo through API, reopened with separate app instance, read source, cached history and verified cascading deletion |
| PASSED  | ESLint, Prettier, Vite production build. Monaco produces a lazy chunk of about 2.78 MB before compression                                            |
| PASSED  | Browser console and page error assertions on the core flow. No unexpected backend errors observed during successful runs                             |
| PASSED  | Anonymous import of public dhiraj2027/RepoDNA at 537f6e0, 50 indexed files, 345 relationships, 5 recent commits and zero parse warnings              |
| NOT RUN | Live Gemini request. Consent, context limits, failure handling and citations tested with a mock                                                      |
| NOT RUN | Native macOS and Linux desktop sessions, automated print output validation and a full accessibility audit                                            |

The demo creates real commits in an isolated fixture directory with fixed synthetic authors and timestamps. Assertions cover ten files, nine symbols, an import cycle, unused imports, a rename and a deletion. Browser checks cover submission, file and function navigation, shortest-path selection, PNG download, simulation and reset, timeline and comparison, health, missing Gemini configuration, Markdown download and reanalysis. Successful download events do not validate every pixel or line of exported content.

### V8 coverage

The report includes server/src and shared JavaScript. Workers run in other isolates and may show 0% despite integration coverage. Client behavior is checked by Playwright and is outside these percentages.

| Scope                     |  Lines |
| ------------------------- | -----: |
| Graph algorithms          |   100% |
| Parser directory          | 97.18% |
| Impact engine             | 96.72% |
| Server and shared overall | 88.23% |

Overall coverage was 675 of 765 lines, 86.4% of statements, 79.16% of branches and 85.48% of functions.

### Benchmarks and live checks

`npm run bench` constructs chains in memory. Each module exports a function and, except for the first, imports and calls its predecessor. Each run analyzes all modules then simulates removing the first file. Timings are a single sequential run, including startup effects in the smaller case.

| Modules | Nodes | Edges | Analyze and build | Simulate | Affected nodes |
| ------: | ----: | ----: | ----------------: | -------: | -------------: |
|      20 |    40 |    38 |           24.1 ms |   3.3 ms |             38 |
|     500 | 1,000 |   998 |          145.6 ms |   4.5 ms |            998 |

A separate traversal test covers a 30,000-node chain. These are synthetic cases. The default 1,500 tracked-file limit is a guardrail, not a measured capacity guarantee. Real-world download size, AST density and history vary.

Run `npm run test:live -- https://github.com/dhiraj2027/RepoDNA` for an optional anonymous network check. To exercise Gemini, configure both backend variables, inspect the repository's suitability for sharing snippets, and explicitly consent in the UI. Provider quotas and charges are separate from local testing.
