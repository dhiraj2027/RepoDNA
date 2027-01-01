# Engineering quality report

The original implementation ended at `4b7dbde`. The review used Windows, Node 24.24.0, Git, an isolated PostgreSQL 17 database and headless Microsoft Edge. Tests used local Git repositories, the real application and deterministic provider substitutes.

## Review history

| Local commit | Root cause and fix                                                                                                                                                                                                      | Verification                                                                                                                       |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `17da5fa`    | Alias resolution depended on declaration order and conflicting exports could invent a call. Prioritize exact and specific mappings, check ambiguity, handle optional calls and separate colliding file and package IDs. | Six resolution fixtures, including cyclic and diamond barrels and reassigned declarations.                                         |
| `68e91b1`    | File-level impact included unrelated symbols and removed consumers. Follow resolved bindings, exclude removed code and propagate uncertainty.                                                                           | Five propagation cases including a two-file cycle and CommonJS destructuring.                                                      |
| `e527b88`    | Broad lockfile and encoding checks dropped valid files. Older empty trees failed import requirements and duplicate requests competed. Preserve historical trees, resolve per revision and share queued work.            | A four-commit Git fixture with empty history, metadata, changed exports, unchanged importer, CR line endings and concurrent reads. |
| `bf15347`    | Publication could discard a healthy cache before a database write. Backup and restore on failure, repair missing objects on refresh and drain workers before cleanup.                                                   | Failed publication, retry, missing objects, timeout and shutdown.                                                                  |
| `3ba54b0`    | Whitespace configuration and empty provider output passed validation. Context slicing assumed LF and parse failures had no import list. Validate configuration, outputs, evidence lines and per-question consent.       | Mocked provider errors, invalid citations, malformed modules and browser consent.                                                  |
| `29a59ad`    | Browser automation competed with development servers. Isolate ports, Vite cache, database and AI settings.                                                                                                              | Concurrent development and browser test sessions.                                                                                  |
| `b53137e`    | Component state vanished on navigation and stream closure on reload erased a valid job. Store symbol, graph and timeline selection in the URL, reconnect per tab and dispose graph instances.                           | Nested functions on one line, refresh, Back, folder state, canvas count, retry, all five simulations and deletion dialogs.         |
| `927e594`    | Listing fetched every row and incompatible snapshots survived reanalysis. Fetch stable pages and evict stale snapshots in the replacement transaction.                                                                  | Memory and query fixtures plus real PostgreSQL uniqueness, invalidation and cascade checks.                                        |
| `26f9933`    | Constructor and callback uses were missed. A later dynamic edge could override stronger evidence. Follow static members and lexical callbacks and prioritize static evidence.                                           | Four fixtures for constructors, shadowing, namespaces and mixed imports.                                                           |
| `e8992a8`    | Immediate termination could prevent a worker from stopping Git. Abort retrieval and allow up to one second for worker exit.                                                                                             | Simulated delayed child close plus real worker integration tests.                                                                  |
| `e398f4c`    | A hidden path destination could return, package-only filters could hide all packages and the editor showed file references for a function. Align these controls with selection.                                         | Paths, package visibility, caller location, zoom, fit, reset and full screen.                                                      |
| `1849322`    | Commit details were isolated. Add a file history view anchored to the selected change and retain it on reload.                                                                                                          | Multiple renames, gaps, path reuse, a bounded window and browser navigation to a deleted file.                                     |
| `a98ba10`    | The overview lacked a keyboard shortcut to content and named file metrics. AI references disappeared from Markdown and were hidden by print CSS. Add skip navigation and preserve citations in both formats.            | Keyboard-only navigation, declined and accepted consent, content checks on both downloads and a rendered PDF.                      |

## Verification results

The test environment uses a disposable PostgreSQL database named `review_test` on loopback. The real application runs on separate Playwright ports with AI and persistent application storage disabled. Reproduction details are in [testing.md](testing.md).

| Check                    | Result                                                                                                                                                                                                             |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Clean dependency install | PASSED. `npm ci --offline --no-audit --no-fund` installed 513 packages from the local cache and generated Prisma in a separate directory. npm warned about a deprecated transitive dependency and install scripts. |
| PostgreSQL               | PASSED. The initial review deployed the migration. The resumed run reported one migration with none pending. Database integration checks used the isolated database.                                               |
| Code quality             | PASSED. ESLint, Prettier and production Vite build. Lazy Monaco still exceeds the bundle warning threshold at approximately 2.78 MB minified.                                                                      |
| Unit and integration     | PASSED. 45 unit and 19 integration tests.                                                                                                                                                                          |
| Browser                  | PASSED. 17 Edge tests. The four layout tests each cover nine pages at one of 375, 768, 1024 and 1440 CSS pixels.                                                                                                   |
| Live services            | NOT RUN in this review. No GitHub import or Gemini call was needed for the local fixtures. The earlier live import is recorded separately in [testing.md](testing.md).                                             |

The browser tests cover malformed input, local import, cancel and retry, refresh, file and symbol navigation, graph controls, PNG download, the five change modes, timeline playback, rapid revision and comparison changes, file history, code health links, AI configuration and opt-in, Markdown content, print media, PDF output, keyboard focus and deletion. The core interaction tests check page and console errors. A PDF header and rendered print styles were checked. Physical printing and full visual fidelity remain unverified.

## Coverage

V8 measured 826 of 916 server and shared lines (90.17%), 88.09% of statements, 82.64% of branches and 87.85% of functions. Graph algorithms reached 100% line coverage, the parser directory 98.89% and impact analysis 98.68%, exceeding the specified targets. Browser code is outside this collector. Worker isolates and application startup report zero instrumented lines even though the API and browser tests exercise them.

## Performance observations

`npm run bench` ran the parser, graph builder and file removal simulation on synthetic chains. These single measurements exclude network, Git history, persistence and browser rendering.

| Modules | Nodes | Edges | Analysis | Simulation | Affected |
| ------: | ----: | ----: | -------: | ---------: | -------: |
|      20 |    40 |    38 |  42.2 ms |     4.4 ms |       38 |
|     500 | 1,000 |   998 | 161.4 ms |     4.0 ms |      998 |

A separate `node --expose-gc` run with 1,500 modules asserted 3,000 unique nodes, 2,998 edges and no cycles or warnings. Removing the first file affected 2 direct and 2,996 indirect consumers. With the input allocated, heap after garbage collection rose from 17.2 MiB before analysis to 23.0 MiB with results retained. Peak process resident memory reached 177.2 MiB. A graph test also exercises a chain of 30,000 nodes. Larger functions and denser graphs may use substantially more memory.

## Remaining limits

- Computed imports, runtime dispatch, framework wiring, ambiguous re-exports and nonstandard aliases may escape static analysis. Risk scores guide review and cannot prove runtime compatibility.
- History follows first parents within the configured window and relies on Git rename detection. Deleting and recreating a path starts a new history.
- Process termination can interrupt cache cleanup. A database transaction cannot make a filesystem rename atomic across devices. Live network cancellation, provider quotas and long-duration memory behavior remain unverified.
- Testing used Edge on Windows. Other browsers, operating systems, physical devices, screen readers and a full accessibility audit remain unverified.
- Restart an older backend to pick up fixes and reanalyze earlier cached repositories for analyzer version 6. In-memory mode clears the index on restart.
