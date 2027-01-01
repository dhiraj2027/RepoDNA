# Architecture

## Request lifecycle

```mermaid
sequenceDiagram
  participant UI as React
  participant API as Express
  participant W as Import worker
  participant Git
  participant DB as Repository store
  UI->>API: POST repositories
  API-->>UI: 202 and repository ID
  UI->>API: GET progress
  API->>W: Validated URL and temporary directory
  W->>Git: Bare shallow clone or synthetic fixture
  W->>Git: Read HEAD tree, blobs and first-parent log
  W-->>API: Stage events, then analysis
  API->>DB: Upsert latest revision
  API-->>UI: Terminal SSE event
  UI->>API: GET repository
  UI->>API: GET source for a selected file
```

The root package manages one client and one server. Vite proxies same-origin requests under `/api`. TanStack Query keeps views consistent within the session. An import refresh clears browser query caches. The server accepts one import and at most one historical worker at a time. Requests for the same snapshot share work. Up to four distinct pending snapshots run in sequence. Excess requests receive HTTP 409. The main thread handles coordination, API reads and simulations. Parsing, history scans and snapshot builds run off-thread.

## Storage

```mermaid
erDiagram
  Repository ||--o{ Snapshot : caches
  Repository {
    string id PK
    string url UK
    string branch
    string revision
    int version
    jsonb analysis
    datetime updatedAt
  }
  Snapshot {
    string id PK
    string repositoryId FK
    string revision
    int version
    jsonb data
  }
```

[Schema](../server/prisma/schema.prisma) and [migration](../server/prisma/migrations/0001_init/migration.sql) describe both tables. A canonical URL identifies a repository. Its short SHA-256-derived ID is a lookup key, never a permission check. A single upsert replaces a complete analysis atomically. A refresh evicts snapshots outside the current history window or with incompatible settings in the same transaction. A repeatable-read transaction returns the total and up to 20 summaries ordered by update time and ID. The compound snapshot key is unique across repository, commit and analyzer version. Repository deletion cascades to snapshots.

The database holds analysis facts and graph JSON, not whole source blobs. Git objects remain in a separate local cache. In memory mode the cache is temporary, with up to eight historical graphs in memory. Terminating the process abruptly can leave temporary directories. Filesystem changes and database writes are separate operations. Publication keeps a backup for rollback on a failed write. An abrupt process or disk failure may still leave orphaned cache data. Large JSON reads, the unbounded number of saved repositories and synchronous impact computation limit scalability.

Reanalysis retrieves HEAD and checks the revision, analyzer version and configured file, size and history limits. A match skips parsing and still refreshes Git objects and metadata. A changed HEAD is parsed afresh. Historical requests reuse matching path and blob IDs from the current analysis and resolve imports again. Commits are newest first along the first parent. A shallow clone requests one extra level to detect truncation and compute the last included diff. Git detects renames heuristically. Following a changed file traces those renames across the loaded commits and preserves the chosen starting commit and path in the URL. Older revisions without JavaScript show any indexed text files or an empty graph. The initial import still requires JavaScript.

## Trust boundary

- Loopback listeners, host and origin checks, JSON body limits and throttling restrict the local API. There is no user authentication.
- Only an exact public GitHub HTTPS owner/repo or the built-in demo is accepted. Remote repositories are never checked out. Git receives argument arrays, a restricted environment, no credential helper, disabled redirects and hooks, and no submodule recursion. RepoDNA never installs or runs imported code.
- Source is selected by a scanned path and read from its recorded blob ID. Symlinks, submodules, common build outputs, binary blobs and oversized files are skipped. No request path is passed to filesystem reads. Monaco is read-only.
- GitHub size metadata is an early estimate. The scanner separately bounds the eligible source payload. Clone traffic and disk usage are not protected by a hard filesystem quota. Workers have a 512 MiB old-generation limit. Timeouts, worker termination and cleanup are best effort for subprocesses.
- AI calls are backend-only, explicitly consented, bounded and tool-free. Evidence links come from known paths and lines. Model prose is untrusted text. Evidence cannot prove every generated claim. The assistant displays prior turns but sends only the latest question and selected evidence.
- Before public use, add authentication, resource ownership checks, CSRF protections, quotas, isolated workers and filesystems, egress restrictions, TLS, retention rules and operational monitoring. Never expose the current server on a public interface.

## Compatibility references

The tested stack uses Node 24 with [Vite](https://vite.dev/guide/), [Tailwind's Vite plugin](https://tailwindcss.com/docs/installation/using-vite) and [Prisma](https://www.prisma.io/docs/orm/reference/system-requirements). See the [Node release schedule](https://nodejs.org/en/about/previous-releases).
