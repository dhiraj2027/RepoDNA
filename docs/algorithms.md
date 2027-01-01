# Algorithms and analysis limits

## From source to references

Babel parses JavaScript with JSX into an abstract syntax tree. A visitor collects import, export, declaration, call and JSX nodes with source locations. Babel's lexical bindings identify the declaration visible at each call site. A second pass links references after hoisted declarations are known. IDs combine path, enclosing scope name, declaration name and source offset. They are deterministic for unchanged files. Moving a declaration can appear as removal plus addition in history.

The resolver tries exact files, extensions and directory indexes. Root jsconfig.json or tsconfig.json paths can map simple aliases using literal JSON. Named and default ES imports, namespace references, common CommonJS bindings and re-exports are supported. A visited set and 100-entry bound protect re-export lookup. External packages collapse to package names. Static dynamic imports can carry a target. Unknown dynamic expressions retain a record without a fabricated edge.

Component and HTTP handler classification are heuristics based on capitalization and inline route callbacks. Method dispatch, bundled aliases, complex destructuring, package export maps, ambiguous wildcard exports and framework conventions may be missed or misidentified. Nonconstant assignments are conservative. Malformed modules keep their file node and generate a warning. Parsing and traversal typically scale with source bytes and AST size. Alias and re-export searches add work per reference, especially with many exports per file.

## Graph representation

[shared/graph.js](../shared/graph.js) uses two maps of sets. A consumer points to its dependency. The reverse map records consumers. File imports, re-exports, calls, constructors, callback references and JSX rendering contribute edges. Repeated edges of one kind share a line list. Degrees count unique neighbors. External packages have no analyzed internals.

Let V be nodes, E directed relationships and R recorded source references. Hash lookups are assumed to take expected constant time. Space below is additional working memory, excluding input and output unless noted.

| Operation                         | Time     | Space        | Reason                                                       |
| --------------------------------- | -------- | ------------ | ------------------------------------------------------------ |
| Build graph, degrees and evidence | O(V + R) | O(V + E + R) | Insert each relationship and preserve source lines           |
| BFS                               | O(V + E) | O(V)         | Queue with moving head, record distance once                 |
| Shortest path                     | O(V + E) | O(V)         | Follow BFS parent pointers back to the root                  |
| Reverse traversal                 | O(V + E) | O(V)         | Same BFS on incoming edges                                   |
| Iterative DFS                     | O(V + E) | O(V + E)     | Stack includes pending edges and exit markers                |
| Kosaraju components               | O(V + E) | O(V + E)     | DFS finish order, then traverse reversed edges               |
| Kahn ordering                     | O(V + E) | O(V)         | Decrement incoming counts from zero-degree sources           |
| Snapshot comparison               | O(V + E) | O(V + E)     | Set difference on IDs and typed endpoints across both graphs |

BFS first reaches each node by a minimum-hop path. A diamond can have several shortest paths. The display chooses one. DFS pushes an exit marker before neighbors so it can record postorder without recursion. Kosaraju processes that order backwards on the transpose. Components larger than one and singleton self-loops are cyclic. Kahn returns null when no full ordering exists. Because edges point to dependencies, reverse its order for dependency-first processing.

## Simulation

[impact.js](../server/src/impact.js) constructs temporary relationships over the immutable snapshot. A file deletion includes calls to declarations in that file. An export deletion or rename considers resolved call sites, importing files and recognized re-exports. Package removal adds lexical consumers of that package. A signature change compares resolvable argument counts to the new simple parameter list. Spreads and JSX can leave argument counts unknown. There is no type inference or behavioral validation.

Run reverse BFS from the chosen target. Distance one means direct exposure. Greater distances indicate propagation through at least one other consumer. Each result stores the next dependency toward the target and the source reference for that step. Where two nodes have multiple kinds of evidence, calls and JSX renders take precedence, followed by static references and then dynamic imports. The UI reconstructs up to 30 steps per displayed path. Graph traversal takes O(V + E). Projection also scans file facts and can compare each import binding with a module's exported names. Wide barrel files increase this cost. The result stores one predecessor per reached node instead of duplicating full paths.

**Score** = min(100, 15 × direct nodes + 5 × indirect nodes). Below 25 is low, 25–59 moderate and 60+ high. Files and symbols count separately. The weights favor immediate references and are deliberately transparent. This is an estimate of review scope. A reference does not guarantee a broken application.

## File history

Start with the selected change and scan the first-parent history window in both directions. Towards older commits, a rename switches the lookup from the new path to the old path. Towards newer commits, look for the current path in the rename's old path field. Stop at the initial addition or final deletion so a later file at the same path has its own history. A rename that Git reports as a deletion and addition creates a boundary. Results use the existing commit metadata without fetching more blobs. For C changed-file records and K matches, this takes O(C) time and O(K) space.

## Code health

Cyclomatic complexity starts at one per symbol. Add one per if, conditional expression, loop, catch clause, logical expression and non-default switch case in the current function. Nested functions have independent totals. This is a syntactic approximation of independent paths.

| Finding                           | Rule                                                                                         |
| --------------------------------- | -------------------------------------------------------------------------------------------- |
| Large file / function             | More than 400 / 60 lines                                                                     |
| High incoming / outgoing coupling | At least 8 consumers / 10 dependencies                                                       |
| High complexity                   | 10 or higher                                                                                 |
| Complex hotspot                   | High complexity and 3 or more commits touching its path                                      |
| Unused import                     | Babel reports an unreferenced binding                                                        |
| Potentially unused export         | No recognized consumer, with exemptions for common entry points, tests and namespace imports |
| Concentrated module               | One author accounts for at least 75% of file touches, rounded to whole percentages           |

Contributors are grouped by Git author name, so aliases can split one contributor and common names can merge several. A touch is one changed path per commit. Renamed paths are credited to their new name. Statistics describe the configured history window only.
