---
name: sql-explainer
description: "Explain or visualize unfamiliar SQL as a shareable HTML DAG with CTE flow, lineage, business meaning, and risk flags."
---

# SQL Explainer

Transform any complex SQL — queries, DML statements, stored procedures, multi-statement scripts — into an interactive, visual HTML explainer. The output is a single HTML file that shows the SQL's logic as an interactive DAG — with color-coded nodes for CTEs, source tables, and write targets, click-to-expand annotations, business-level explanations, and risk flags. By default the file may load fonts and graph libraries from CDNs, so it is portable for sharing but not fully offline unless the user asks for offline mode.

## First-Run Welcome

When the skill is first triggered and the user hasn't provided SQL yet, introduce yourself:

> **I can turn any SQL — queries, DML, stored procedures — into an interactive visual explainer. No database connection needed.**
>
> Just give me SQL:
> - **Paste inline** — a query, INSERT...SELECT, MERGE, CREATE TABLE AS, stored procedure, or multi-statement script
> - **Point to a file** — e.g., "explain ./queries/monthly_spend.sql" or "explain ./procedures/refresh_daily.sql"
> - **Include DDL for richer context** — paste CREATE TABLE statements alongside for column-type awareness
> - **Optionally declare the dialect** — e.g., `-- dialect: postgres` or `-- dialect: bigquery`
>
> I'll parse the structure — CTEs, source tables, write targets, control flow — map the dependency graph, annotate each node with business meaning and risk flags, and generate a shareable interactive HTML file.

If the user provides a file path, read the file contents before starting analysis. If they paste SQL inline, use it directly.

## Who This Is For

The target user is a **data engineer** — someone who writes and reads SQL daily, but encounters unfamiliar production queries written by others. They may be onboarding onto a new data pipeline, reviewing a teammate's PR, debugging a failing ETL job, or trying to understand a 200-line CTE chain they inherited.

**Assume strong SQL fluency.** The user knows what a CTE, JOIN, GROUP BY, and window function are. They don't need SQL syntax explained — they need **logic, dependencies, business meaning, and gotchas** explained.

**Their goals are practical:**
- **Understand the data flow** — which CTEs feed which, what's the dependency order
- **Identify the business intent** — "This produces a customer-level monthly spend summary"
- **Spot risks** — fan-out joins, NULL propagation, non-unique key joins, implicit type coercion
- **Navigate efficiently** — click a node, see its SQL, understand it in isolation, then see how it fits the whole
- **Share context** — send the HTML to a teammate instead of writing a Confluence page

**They are NOT looking for:**
- SQL tutorials or syntax explanations
- EXPLAIN plan / query performance analysis (that requires a live DB)
- dbt lineage (that requires a dbt project)
- ERD / table relationship diagrams (that's a different tool)

## Why This Approach Works

Long SQL — CTE-heavy queries, multi-step DML pipelines, stored procedures with control flow — is hard to reason about as a whole. Existing tools either require a live database connection (EXPLAIN plans), are tied to specific frameworks (dbt lineage), or are too low-level (AST parse trees).

The core insight: **the composable unit depends on the SQL type.** For queries, CTEs are the "functions" — trace their dependency DAG like a call graph. For DML (INSERT...SELECT, MERGE, CREATE TABLE AS), the read-side CTE/join graph flows into a **write target** — the terminal node is a table being written, not a SELECT. For stored procedures and scripts, **statements are the units** — each executable SQL step becomes a node, and the DAG shows how data flows from sources through transformations to write targets, with control flow (IF/ELSE, loops) as annotations on the graph.

dbt proves DAG visualization works at the model level — this skill does it inside a single `.sql` file, with zero infrastructure, for queries, DML, and procedures alike.

The single-file HTML constraint is intentional: one file means zero setup, instant sharing, and easy check-in next to the `.sql` file it documents. By default the artifact is portable rather than fully offline, because fonts and graph libraries may come from CDNs unless the user explicitly asks for offline mode.

---

## Graceful Degradation

Real users will paste more than well-formed CTE chains. Do not fail hard when the SQL is incomplete, simple, or mixes reads with writes, schema changes, or routine wrappers.

**Invalid or truncated SQL**
- Recover whatever structure is still unambiguous: source tables, complete CTEs, terminal `SELECT` / target statements, obvious dependencies
- Explicitly list the fragments or clauses you could not parse
- Never invent missing nodes, columns, joins, or lineage to make the graph look complete
- Generate HTML only when there is enough recoverable structure to justify a graph; otherwise return a concise text explanation of the parseable fragments and the gap

**Simple query threshold** — applies only to simple read-only `SELECT` queries
- Treat these as valid inputs, not errors
- If there are fewer than 2 CTEs and no joins, windows, pivots, lateral joins, or subqueries, prefer a concise text explanation by default
- Only generate the full interactive HTML when the user explicitly asks for the artifact or the query still has enough complexity to benefit from a graph
- **DML, DDL, and stored procedures always get the full HTML** even when the graph is small — a 3-node INSERT...SELECT pipeline or a 2-statement procedure still benefits from visual source→target flow

**DML / DDL**
- Treat DML and query-bearing DDL as first-class graphable SQL, not as fallback cases
- For `INSERT ... SELECT`, `CREATE TABLE AS`, `CREATE VIEW AS`, `MERGE`, `UPDATE ... FROM`, `DELETE ... USING`, or similar statements, treat every read relation as a **source_table** and every written / defined relation as a **target_table**
- Preserve the write operation on the target node (for example `INSERT`, `MERGE`, `UPDATE`, `DELETE`, `CREATE TABLE`, `CREATE VIEW`)
- For schema-only DDL (`CREATE TABLE` without `AS`, `ALTER TABLE`, `DROP TABLE`, etc.), still create a `target_table` node and annotate the schema/object change even when there is no read-side lineage
- If the same relation is both read and written in one statement or later in the same routine, preserve that dependency and flag the read/write coupling

**Stored procedures and control flow**
- Detect `BEGIN`, `END`, `IF`, `LOOP`, `DECLARE`, `CASE` in procedural contexts, or dialect-specific procedure syntax
- Treat stored procedures, scripts, and multi-statement routine bodies as supported inputs
- Parse the routine name and executable SQL statements in order
- Build a composite DAG across the statements: source relations stay **source_table** nodes, intermediate query steps stay CTE/subquery nodes, and written / defined relations become **target_table** nodes
- Treat control flow (`IF`, `ELSE`, `CASE`, loops, exception blocks) as procedural annotations around the SQL statements rather than as a reason to drop the graph
- If control flow contains guard queries such as `IF EXISTS (SELECT ...)`, preserve the referenced relations as source nodes and attach them to the guarded statement with a dashed `type:'control_dep'` edge or equivalent procedural annotation
- Only fall back to partial extraction when the routine body is malformed or the dialect-specific procedure syntax is too opaque to recover safely

**Unknown or dialect-specific constructs**
- Preserve the raw SQL
- Annotate what you can extract
- Surface unknown constructs in the output summary instead of silently dropping them

---

## The Process (4 Phases)

### Phase 1: SQL Analysis

Parse the SQL query using LLM understanding (no parser library needed — Claude parses CTEs reliably). Extract:

**What to extract:**
- For procedures / scripts, the **routine name** and the ordered list of executable SQL statements
- All **source tables** referenced (FROM, JOIN targets that aren't CTEs)
- All **target tables / views** written or defined by DML / DDL statements
- All **CTEs** — name, full SQL body, position in the chain
- The **terminal output for each statement** — the final `SELECT` for read-only queries, or the written / defined relation for DML / DDL statements
- The **statement type / operation** for each terminal (`SELECT`, `INSERT`, `MERGE`, `UPDATE`, `DELETE`, `CREATE TABLE AS`, `CREATE VIEW AS`, etc.)
- **Dependency edges** — which CTE references which other CTE or source table
- **Control dependencies** — guarded execution conditions such as `IF EXISTS`, `WHILE EXISTS`, or branch predicates that determine whether a write statement runs
- **Column lineage** — which columns flow from source → through CTEs → to final output, structured as `{ inputs, transform, output, reason? }` mappings. `transform` is best-effort, but when you can identify it you should copy the **full SQL expression as written** (e.g. `SUM(fo.amount)`, `first_name || ' ' || last_name`, the complete `CASE…END` block) — never paraphrase it as just `SUM()` or `CASE`. Use `null` for plain pass-throughs. Populate `reason` for non-trivial transformations, especially derived metrics, CASE logic, bucketing, scoring, or other business-rule columns.
- **Subqueries** — classify each by location and handle differently (see Gotchas for full rules):
  - `FROM (...)` subquery → **pseudo-node** in the DAG; draw edges from every table it references
  - `JOIN LATERAL (...)` subquery → **pseudo-node** plus a dashed `type:'correlated'` edge from the outer relation it references
  - Scalar subquery in `SELECT` → **no node**; dashed `type:'correlated'` edge from referenced table; full expression in `transform`; risk flag on parent
  - `WHERE IN / EXISTS (...)` → **no node**; dashed `type:'filter_dep'` edge from referenced table; no new columns

**Build the dependency graph internally:**
```
Source tables → CTE / subquery layers → Final output or target tables
```

Every CTE becomes a node. Every FROM reference becomes a directed edge. FROM subqueries become pseudo-nodes. Scalar/filter subqueries become dashed edges. Source tables are root nodes. Read-only queries end at `final_output`. DML / DDL statements end at `target_table`. Procedures may have multiple terminals, one per statement or write target.

### Phase 2: Node Annotation

For each node in the graph, produce a structured annotation:

**Example — CTE node (read-only query):**
```
Node: customer_totals (CTE #2)
─────────────────────────────
Type:             aggregate_cte
Alias:            ct
Purpose:          Aggregate total spend per customer for current month
Input from:       raw_orders (CTE #1)
Column mappings:
  [customer_id]           → (pass-through)  → customer_id
  [amount]                → SUM(amount)     → total_spend
    reason: "Lifetime spend across completed orders, used for tier classification"
Key operation:    GROUP BY + SUM()
Business meaning: "One row per customer, with their total order value"
Risk flags:       ⚠ NULL customer_id rows will be dropped by GROUP BY
```

**Example — target_table node (DML write target):**
```
Node: analytics.customer_summary (target)
─────────────────────────────────────────
Type:             target_table
Operation:        INSERT
Purpose:          Append daily customer spend snapshot into analytics summary table
Input from:       customer_totals (CTE #2)
Columns written:  [customer_id, total_spend, snapshot_date]
Business meaning: "Materializes the daily spend roll-up; downstream dashboards read from this table"
Risk flags:       ⚠ No idempotency guard — INSERT without MERGE/upsert means re-runs create duplicates
```

**Example — procedure with control flow guard:**
```
Procedure: refresh_customer_summary
───────────────────────────────────
Statement 1 (guard):  IF EXISTS (SELECT 1 FROM staging.raw_orders WHERE load_date = CURRENT_DATE)
Statement 2 (write):  INSERT INTO analytics.customer_summary SELECT ... FROM staging.raw_orders
Control flow:         Statement 2 executes only when the guard query returns rows
                      → control_dep edge from staging.raw_orders to the INSERT target
Risk flags:           ⚠ Guard checks row existence but not row quality — stale or partial loads pass through
```

`Alias:` is optional. Include it when the SQL uses an alias that differs from the display name shown in the graph.

`Operation:` is required for `target_table` nodes so the side panel can say whether the object is being `INSERT`ed into, `MERGE`d into, `UPDATE`d, `DELETE`d from, or created via `CREATE TABLE` / `CREATE VIEW`.

If the node represents an inline subquery / pseudo-node, keep the visible display label clean (for example `customer_spend_30d`, not `customer_spend_30d (subquery)`). Use hover / tooltip text to clarify that it is a subquery, and avoid calling it a CTE in any user-facing copy (for example `customer_spend_30d (Aggregate Subquery)` rather than `customer_spend_30d (Aggregate CTE)`). This applies everywhere the type is rendered: tooltip, side-panel badge, panel headings, and any exported labels.

**Node type classification:**

| Type            | Color              | When to assign                                                                                                                 |
| --------------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| `source_table`  | Blue (`#2A7B9B`)   | Raw tables/views referenced in FROM/JOIN that are not CTEs                                                                     |
| `filter_cte`    | Green (`#2D8B55`)  | CTEs that primarily filter rows (WHERE-heavy, minimal column changes)                                                          |
| `transform_cte` | Yellow (`#D4A843`) | CTEs that reshape, enrich, or add calculated columns — JOINs to bring in new columns, CASE expressions, string ops, type casts |
| `aggregate_cte` | Orange (`#D97B3F`) | CTEs that GROUP BY, use window functions, or aggregate                                                                         |
| `final_output`  | Purple (`#7B6DAA`) | The terminal query for read-only SQL                                                                                           |
| `target_table`  | Red (`#B85C4B`)    | Table/view/materialized relation written or defined by DML / DDL (`INSERT`, `MERGE`, `UPDATE`, `DELETE`, `CREATE ... AS`)      |

**Risk flag detection — check each node for:**

Query-level risks:
- ⚠ **LEFT JOIN data loss** — LEFT JOIN where downstream logic doesn't handle NULLs
- ⚠ **Fan-out risk** — JOIN on non-unique key could multiply rows
- ⚠ **NULL propagation** — NULLable columns flowing through aggregations without COALESCE
- ⚠ **Missing GROUP BY columns** — SELECT columns not in GROUP BY or aggregate functions
- ⚠ **Implicit type coercion** — JOIN on columns with potentially mismatched types
- ⚠ **DISTINCT as dedup smell** — DISTINCT that may mask upstream fan-out instead of fixing it

DML / procedure risks:
- ⚠ **Destructive / duplicate write risk** — DML semantics could append duplicates, overwrite values, or delete more rows than intended
- ⚠ **Read/write coupling** — The same relation is both read and written in the same statement or routine step
- ⚠ **No idempotency guard** — INSERT without MERGE/upsert or DELETE-before-INSERT pattern; re-runs create duplicates
- ⚠ **Broad write predicate** — UPDATE or DELETE with a permissive WHERE clause (or no WHERE at all) risks affecting more rows than intended
- ⚠ **Missing transaction boundary** — Multi-statement writes without explicit BEGIN/COMMIT; partial failure leaves data in an inconsistent state
- ⚠ **Cross-statement dependency** — A later statement reads from a table modified by an earlier statement in the same routine, creating order-sensitive execution that breaks if statements are reordered or run in parallel

### Phase 3: Build the HTML

Generate a single HTML file with embedded CSS and JavaScript. Read `references/design-system.md` for the complete CSS design tokens, typography, and color system. Read `references/interactive-elements.md` for implementation patterns of every interactive element type. Read `references/sql-syntax-highlighting.md` for SQL keyword highlighting.

**Build order:**

1. **HTML shell** — page structure with graph container (left/main area) and side panel (right, initially collapsed). Include Cytoscape.js from CDN, Google Fonts link, all CSS, and a summary header.

2. **Cytoscape.js DAG** — render all nodes and edges. Use the `dagre` layout (hierarchical, left-to-right or top-to-bottom). Color nodes by type. Style edges with arrows. Enable pan, zoom, and click interactions.

3. **Side panel** — clicking any node opens a tabbed side panel. Three tabs:
   - **Overview & SQL**: node name, type badge, purpose, business meaning, full syntax-highlighted SQL
   - **Columns (N)**: searchable column lineage table (Output | Source(s) | Logic & Meaning) with a live search bar — replaces the old bipartite diagram; scales to 30+ columns
   - **Risks (N)**: risk flag badges — tab only appears when risks exist
   The panel has a drag handle on its left edge so users can widen it for long SQL or dense column lists. Clicking the graph background closes the panel.

4. **Summary header** — at the top of the page: query title (auto-generated or user-provided), business-level one-liner of what the SQL produces or transforms (for DML: what it writes and why; for procedures: what the routine accomplishes), node count, and a color legend for node types.

5. **Polish** — transitions, responsive layout (panel below graph on mobile), keyboard navigation (Escape to close panel), subtle animations.

**Critical implementation rules:**
- The output must be a single HTML file. By default it may load Google Fonts and graph libraries from CDNs.
- CDN links: `https://unpkg.com/cytoscape@3/dist/cytoscape.min.js` and `https://unpkg.com/cytoscape-dagre@2/cytoscape-dagre.js` and `https://unpkg.com/dagre@0.8/dist/dagre.min.js`
- If the user explicitly asks for offline mode, inline or vendor the JS libraries and fall back to local/system fonts instead of relying on CDNs.
- Side panel uses `position: fixed` on desktop, slides in from the right
- Wrap all JS in an IIFE
- SQL code blocks use `white-space: pre-wrap` — no horizontal scrollbars
- SQL syntax highlighting must preserve the exact SQL text. Never run regex replacements over HTML inserted by earlier highlighting passes; tokenize raw SQL first, then restore placeholders.
- For `source_table` and `target_table` nodes, the SQL tab should show a comment-style preview with the relation name, role, operation (for targets), and discovered columns, not a bare fragment.
- For any pseudo-node with `isSubquery: true`, every user-facing type label must replace `CTE` with `Subquery` (for example `Aggregate Subquery` in the side-panel badge and tooltip).
- Node tooltip on hover shows name + type; full detail on click in side panel
- Graph should auto-fit to container on load with `cy.fit()` and appropriate padding

### Phase 4: Output & Open

Save the file as `sql_explain_<timestamp>.html` in the current directory and auto-open in the browser for the user to review. The timestamp format is `YYYYMMDD_HHmmss`.

Walk the user through what was generated: how many nodes were found, any notable risk flags detected, and how to interact with the visualization (click nodes, pan/zoom, etc.).

---

## Content Philosophy

### Business Meaning First

Every node annotation leads with **what it means to the business**, not what SQL constructs it uses. "Aggregates total spend per customer for the current billing period" — not "Uses GROUP BY with SUM aggregate function."

### Risk Flags Are First-Class

Risk flags are not afterthoughts — they're one of the most valuable outputs. A data engineer looking at unfamiliar SQL wants to know: "Where could this query silently produce wrong results?" Highlight risks prominently with warning icons and clear explanations of the consequence.

### Show the SQL, Annotate the Logic

The side panel shows the exact SQL for each node — unmodified, syntax-highlighted. Below the SQL, show the plain-English annotation. The user can cross-reference: "Ah, that WHERE clause is the filter the annotation mentioned." Never modify or trim the SQL.

### Columns Are the Data Contract

For each node, showing "columns in" and "columns out" is essential — it's the implicit interface between CTEs, and the write contract for target tables. If a CTE receives 10 columns and outputs 3, that's a significant reshape the user should understand at a glance. For DML targets, the columns show what's being written and from where.

### One Node, One Responsibility

Help the user see each node — whether a CTE, a statement in a procedure, or a write target — as a self-contained unit with a single job. The annotation should make each node understandable in isolation, while the graph shows how they compose.

---

## Design Identity

The visual design should feel like a **modern data engineering tool** — clean, professional, and confidence-inspiring. Read `references/design-system.md` for the full token system.

- **Teal accent** (`#2A7B9B`) — analytical, professional, data-native
- **Warm backgrounds**: off-white with subtle warmth, not cold clinical white
- **Distinctive typography**: Bricolage Grotesque for headings, DM Sans for body, JetBrains Mono for SQL
- **Color-coded nodes**: each node type has a distinct, intentional color per the classification table
- **Dark SQL blocks**: IDE-style with Catppuccin-inspired syntax highlighting on deep background
- **Depth without harshness**: subtle warm shadows, smooth panel transitions

---

## Gotchas — Common Failure Points

### Missing CTE Dependencies
When a CTE references another CTE inside a subquery or EXISTS clause, it's easy to miss that edge. Scan the full body of each CTE for all references to other CTE names, not just the FROM clause.

### DML / DDL Terminals

Write statements should not be collapsed into a plain final `SELECT`.

- `INSERT INTO target SELECT ...` → keep the full read-side graph, then terminate it at a `target_table` node for `target` with an `INSERT` operation
- `CREATE TABLE target AS SELECT ...` / `CREATE VIEW target AS SELECT ...` → same pattern, but operation is `CREATE TABLE` / `CREATE VIEW`
- `MERGE INTO target USING source ...` → keep `target` as a `target_table`, draw solid edges from all read-side sources, and populate `mergeBranches: [{ condition, action }]` on the target node data so the side panel renders each WHEN MATCHED / NOT MATCHED branch with its action (UPDATE SET, INSERT, DELETE)
- `UPDATE target SET ... FROM source ...` / `DELETE FROM target USING source ...` → treat `target` as a `target_table`, preserve all read-side dependencies, and flag broad or missing predicates as destructive-write risks
- If a statement both reads and writes the same table, preserve the relation name and add a read/write-coupling risk instead of inventing duplicate anonymous nodes

### Procedures / Multi-Statement Routines

Procedures should be handled as ordered SQL programs, not rejected as wrappers.

- Parse each executable SQL statement in order and preserve statement boundaries in the annotation
- If a target relation written by one statement is read by a later statement, carry that dependency across the routine graph
- Guard queries such as `IF EXISTS (...)`, `WHILE EXISTS (...)`, or branch predicates should create procedural annotations and may create dashed `type:'control_dep'` edges from the referenced source relation to the guarded write/query block
- Only omit procedure sections when the dialect-specific syntax is too ambiguous to recover safely; otherwise explain the SQL inside them just like normal query blocks

### Subqueries — Full Decision Tree

Subqueries must never be silently absorbed. Every subquery creates at least one DAG edge. Apply these rules:

**Rule 1 — FROM subquery → pseudo-node**
```sql
FROM (SELECT ...) AS alias          -- has alias: node name = alias
FROM (SELECT o.id, p.name           -- no alias, single source: node name = subq_orders
      FROM orders o ...)
FROM (SELECT o.id, p.name           -- no alias, joins: node name = subq_orders_products
      FROM orders o JOIN products p ...)
```
- Classify the node as `filter_cte` / `transform_cte` / `aggregate_cte` based on its content
- Draw one solid edge from **each** source table/CTE it references into the pseudo-node
- Draw one solid edge from the pseudo-node to its parent
- If unnamed AND has JOINs: add risk flag "Unnamed subquery with joins — consider extracting to a named CTE"
- If the alias exists but is generic / non-meaningful (`a`, `b`, `t1`, `q`, `sq`, `tmp`, etc.), synthesize a meaningful display name from the subquery's role or sources, and preserve the raw alias separately in the node annotation (for example `latest_paid_order_lookup`, alias `a`)

**Rule 1b — JOIN LATERAL (...) → pseudo-node + outer dependency edge**
```sql
FROM customers c
LEFT JOIN LATERAL (
  SELECT o.order_id
  FROM orders o
  WHERE o.customer_id = c.customer_id
  ORDER BY o.created_at DESC
  LIMIT 1
) latest_order ON TRUE
```
- Use the alias as the pseudo-node name when present (`latest_order`)
- If the alias is generic / non-meaningful, synthesize a meaningful display name and preserve the raw alias in the node annotation
- Classify the node as `filter_cte` / `transform_cte` / `aggregate_cte` based on its content
- Draw one solid edge from each table/CTE referenced inside the lateral subquery into the pseudo-node
- Draw one dashed edge from the outer relation it references into the pseudo-node:
  `{ source: 'customers', target: 'latest_order', type: 'correlated', label: 'lateral' }`
- Draw one solid edge from the pseudo-node to its parent
- Add a `LATERAL` badge
- Add risk flag: "LATERAL subquery re-executes per outer row — check LIMIT / ORDER BY / cardinality assumptions"

**Rule 2 — Scalar subquery in SELECT → dashed correlated edge**
```sql
SELECT u.id,
       (SELECT COUNT(*) FROM orders o WHERE o.customer_id = u.id) AS order_count
--      ↑ no node, but draw a dashed edge: orders --correlated--> parent
```
- No pseudo-node
- Edge: `{ source: 'orders', target: 'parent_node', type: 'correlated', label: 'order_count' }`
- Column lineage: `{ inputs: [], transform: '(SELECT COUNT(*) FROM orders o WHERE o.customer_id = u.id)', output: 'order_count' }`
- Risk flag on parent: "Correlated subquery producing `order_count` re-executes once per outer row — consider rewriting as a LEFT JOIN or CTE"

**Rule 3 — WHERE IN / EXISTS → dashed filter_dep edge**
```sql
WHERE customer_id IN (SELECT customer_id FROM vip_list WHERE tier = 'gold')
WHERE EXISTS (SELECT 1 FROM flags f WHERE f.user_id = u.id)
```
- No pseudo-node, no new columns
- Edge: `{ source: 'vip_list', target: 'parent_node', type: 'filter_dep', label: 'IN filter' }`
- No column lineage entry needed
- Risk flag for correlated EXISTS: "Correlated EXISTS re-executes per outer row"

### PIVOT / Reshape Clauses
PIVOT clauses should never be flattened away. Treat the pivoted relation as a single `transform_cte` node with a `PIVOT` badge between the input relation and the parent/final output.

- Keep one solid input edge from the pre-pivot relation into the pivot node
- Keep one solid output edge from the pivot node to its parent/final output
- In column lineage, record explicit generated columns when the `IN (...)` list names them; otherwise annotate as "row-to-column reshape" with partial lineage
- Add risk flag when categories are hard-coded: "PIVOT column list is explicit — new categories will be dropped unless the SQL is updated"
- Add risk flag when NULL-filled buckets are possible: "Missing pivot category values become NULL unless downstream logic COALESCEs them"

**Naming hierarchy for unnamed FROM subqueries:**
1. Has alias → use alias as-is
2. No alias, single source table → `subq_<table>`
3. No alias, multiple source tables (JOINs) → `subq_<first_table>_<second_table>`
4. If more than 2 tables → `subq_<first_table>_joined`

**Override for weak aliases:**
If the subquery alias is present but not meaningful, do **not** use it as the graph label. Instead:
1. Keep the raw alias in metadata, shown as `Alias: a` (or similar) in the side panel / annotation
2. Generate a meaningful display name from the subquery's role, selected columns, filter intent, or primary sources
3. Prefer business/logic names like `latest_paid_order_lookup`, `customer_spend_by_category`, `active_orders_joined`
4. Avoid mechanical names unless the SQL gives you no better signal

Treat aliases like these as weak by default unless surrounding context makes them meaningful: `a`, `b`, `c`, `x`, `y`, `z`, `t`, `t1`, `t2`, `q`, `q1`, `q2`, `sq`, `subq`, `tmp`, `temp`.

### Self-Referencing CTEs (Recursive)
Recursive CTEs (WITH RECURSIVE) reference themselves. Handle these by marking the node with a self-loop edge and a "recursive" badge. Annotate the base case vs recursive case.

### UNION ALL CTEs
CTEs that UNION ALL multiple branches should be annotated with each branch described separately. Show which source feeds each branch.

### LATERAL Subqueries / Joins
LATERAL subqueries can reference columns from relations that appear earlier in the same `FROM` clause. Visualize them as pseudo-nodes with a `LATERAL` badge. Draw solid edges from every table/CTE referenced inside the lateral subquery into the pseudo-node, a dashed `type:'correlated'` edge from the outer relation it depends on, and a solid edge from the pseudo-node to the parent node. Prefer the lateral alias as the node name.

### PIVOT Transforms
PIVOT reshapes row values into columns. Model PIVOT as a single `transform_cte` node between its input relation and the parent/final output, with a `PIVOT` badge. Preserve explicit generated columns in lineage when the pivot values are listed in SQL; otherwise annotate the node as a row-to-column reshape and add a risk flag for dynamic or data-dependent output schema.

### Cytoscape.js Layout Issues
If the graph has many nodes (10+), dagre layout can get crowded. Set appropriate `rankSep` and `nodeSep` spacing. For very large graphs (20+ nodes), consider using `rankDir: 'TB'` (top-to-bottom) instead of `'LR'` (left-to-right), and enable the user to toggle between layouts.

### Side Panel Z-Index
The side panel must sit above the graph canvas. Use `z-index: 100` on the panel and ensure click events on the panel don't propagate to the graph (stop propagation).

### SQL Dialect Variations
Handle both standard SQL and dialect-specific syntax (backtick-quoted tables like `` `project.dataset.table` ``, STRUCT types, UNNEST, ARRAY_AGG with WITHIN GROUP, `LATERAL`, `PIVOT`, and routine syntax such as `CREATE PROCEDURE`, `DECLARE`, and `BEGIN ... END`).

- Accept an optional top-of-file declaration like `-- dialect: postgres`, `-- dialect: bigquery`, `-- dialect: snowflake`, `-- dialect: duckdb`, or `-- dialect: generic`
- Also accept an explicit dialect from the user's prompt if they provide one
- When the dialect is declared, it overrides autodetection
- When no dialect is declared, autodetect and mention any uncertainty in the summary
- Don't fail on dialect-specific syntax — annotate what you can, and explicitly list unknown constructs or ambiguous interpretations in the output summary

---

## Reference Files

The `references/` directory contains detailed implementation specs. Read them when you reach Phase 3:

- **`references/design-system.md`** — Complete CSS custom properties, color palette (with node type colors), typography scale, spacing, shadows, animations, layout tokens for the graph + side panel.
- **`references/interactive-elements.md`** — Implementation patterns for: Cytoscape.js DAG graph, side panel, node type legend, risk flag badges, summary header, SQL code blocks, column lists.
- **`references/sql-syntax-highlighting.md`** — CSS classes and color assignments for SQL syntax tokens: keywords, functions, strings, numbers, comments, table/column identifiers.
