# Local REST API

Base URL `http://127.0.0.1:4310/api/v1`. Vite proxies `/api`. Requests and responses use JSON except event streams and 204 responses. Errors use an `error` string. The server rejects nonlocal hosts and foreign origins. Send writes with Content-Type application/json. Bodies are limited to 16 KiB.

```sh
curl http://127.0.0.1:4310/api/v1/health
curl -H 'Content-Type: application/json' -d '{"url":"demo"}' http://127.0.0.1:4310/api/v1/repositories
```

Use the returned `id` in place of `:id`. Replace `demo` with a public GitHub URL to import a real repository. POST the same URL again to check for a new revision.

| Method and path                                 | Result                                                                                                     |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| GET /health                                     | Process status                                                                                             |
| GET /repositories?page=1                        | items and total, 20 per page                                                                               |
| POST /repositories                              | 202 with id, state and stage                                                                               |
| GET /repositories/:id/status                    | Latest job state or idle                                                                                   |
| GET /repositories/:id/progress                  | SSE data objects until ready, failed or cancelled                                                          |
| POST /repositories/:id/cancel                   | 204 before the saving stage                                                                                |
| GET /repositories/:id                           | Metadata and analysis including files, symbols, graph, warnings, history, churn, findings and contributors |
| DELETE /repositories/:id                        | 204 with body `{"confirm":"demo"}` or exact stored URL                                                     |
| GET /repositories/:id/files                     | Scanned file facts without complete raw source                                                             |
| GET /repositories/:id/source?path=lib%2Fcart.js | Text of indexed UTF-8 file                                                                                 |
| GET /repositories/:id/symbols                   | Symbol locations and complexity                                                                            |
| GET /repositories/:id/graph                     | Nodes, directed edges and cycle groups                                                                     |
| POST /repositories/:id/simulate                 | Affected nodes, predecessor links, risk and optional arity diagnostics                                     |
| GET /repositories/:id/history                   | Commits and limited flag                                                                                   |
| GET /repositories/:id/commits/:hash             | Graph for an included full commit hash                                                                     |
| GET /repositories/:id/health                    | Evidence-backed findings                                                                                   |
| GET /repositories/:id/contributors              | Author summaries                                                                                           |
| GET /repositories/:id/assistant                 | Boolean configured flag                                                                                    |
| POST /repositories/:id/assistant                | Requires `question` up to 800 characters and `consent: true`. Returns answer and evidence references       |
| GET /repositories/:id/documentation             | Markdown string in `markdown`                                                                              |

The client computes neighbors, shortest paths and graph comparisons locally from the same graph representation. This avoids extra requests when changing selection.

```json
{ "action": "Remove file", "target": "lib/cart.js" }
```

Use the graph ID for an exported function with `Remove export`, `Rename export` or `Change signature`. Supply a `proposal` for the latter two. Use an identifier for a rename or a comma-separated list of simple parameter names for a signature. Use `()` for zero parameters. For `Remove dependency` select an external package ID such as `pkg:react`.

Validation failures return 400, disallowed requests 403, missing objects 404, conflicts 409, excessive bodies 413, unsupported snapshots 422 and throttling 429. Gemini can return 502 or 503. Async import failures are delivered in job events after HTTP 202. A failed refresh normally leaves the previous completed analysis accessible.
