# Interview guide

## A two-minute walkthrough

Start with a concrete question. If the storefront changes how it computes a cart total, what should we retest? Load the demo, find the import cycle connecting cart and tax, and follow the reference to the source. Simulate a change to the exported total function. Distinguish a caller from an indirectly exposed component. Compare the first commit to the storefront revision and explain which relationships appeared. End by resetting the simulation and showing the original source.

## Questions to prepare for

**Why build this tool?** Searching names can conflate unrelated functions, while reading a diff alone can hide callers in distant modules. Combining lexical bindings, graph traversal and Git history gives reviewers evidence they can inspect directly.

**Why use an AST?** Syntax distinguishes real imports from comments and string contents. Babel scopes disambiguate shadowed declarations. Deferred linking handles references to later declarations. A separate module pass resolves relative paths and common aliases.

**Why store both graph directions?** A developer reading a module wants its dependencies. A reviewer changing one wants its consumers. Reverse adjacency answers the second question without scanning every edge at each hop. The cost is another index proportional to graph size.

**Why BFS for simulation?** Edges are unweighted. First discovery gives shortest dependency distance, while parents provide an explanation with bounded storage. A visited map prevents infinite traversal through cycles.

**How do you detect cycles?** Kosaraju finds mutually reachable groups using two iterative DFS passes. A group of one is cyclic only if it points to itself. The implementation avoids JavaScript call-stack limits on long chains.

**How does the timeline preserve the current state?** Imports retain a local Git object store. Snapshot workers read trees and blobs by validated commit ID without a checkout. Unchanged lexical facts can be reused, but resolution must run again because a neighboring module may have moved.

**Why PostgreSQL with JSONB?** Most views read one cohesive analysis. An atomic upsert avoids a large set of per-symbol queries. A unique snapshot index prevents duplicates. The trade-off is coarse reads. At larger scale, normalize high-query facts, stream neighborhoods and page history independently.

**How do you keep untrusted code safe?** Use only validated public GitHub HTTPS URLs, avoid running scripts or checking out imported content, skip symlinks, constrain workloads and use one-way text rendering. A worker helps responsiveness. It is not an operating-system security boundary.

**How do you know a change breaks callers?** Static analysis alone cannot establish that. An arity mismatch may be intentional, a dynamic dispatch may be missed, and a public export may have external users. Use the report to decide what to inspect, then test those behaviors in an appropriate environment.

**Where would you optimize next?** Profile JSON transfer, Git diff subprocesses and AST time separately. Cache lexical analysis by content ID and parser version, then invalidate affected resolution entries. A large shared service would also need access control and resource isolation before parallelism.

**What would you demonstrate if AI were unavailable?** The entire demo, including source-linked simulation, historical comparison and deterministic Markdown. The optional assistant ranks names, file paths and a graph neighborhood, receives only bounded excerpts and has no execution tools.
