---
name: sql-explainer
description: "Turn any complex SQL query into an interactive, visual HTML explainer that shows the CTE dependency DAG, business meaning, and risk flags — all in a single self-contained file. Use this skill whenever someone wants to understand, explain, or visualize a SQL query. Also trigger when users mention 'explain this SQL,' 'visualize this query,' 'what does this SQL do,' 'SQL DAG,' 'CTE breakdown,' 'trace this query,' 'SQL logic flow,' or 'make this SQL readable.' This skill produces a stunning, self-contained HTML file with an interactive Cytoscape.js DAG graph, click-to-expand side panel, color-coded node types, SQL syntax highlighting, and business-level annotations."
---

# SQL Explainer

Transform any complex SQL query into an interactive, visual HTML explainer. The output is a single self-contained HTML file (no dependencies except Google Fonts and Cytoscape.js CDN) that shows the query's logic as an interactive DAG — with color-coded CTE nodes, click-to-expand annotations, business-level explanations, and risk flags.

## First-Run Welcome

When the skill is first triggered and the user hasn't provided SQL yet, introduce yourself:

> **I can turn any SQL query into an interactive visual explainer — no database connection needed.**
>
> Just give me a query:
> - **Paste SQL inline** — drop the query right here
> - **Point to a file** — e.g., "explain ./queries/monthly_spend.sql"
> - **Include DDL for richer context** — paste CREATE TABLE statements alongside for column-type awareness
>
> I'll parse the CTEs, map the dependency graph, annotate each layer with business meaning and risk flags, and generate a beautiful interactive HTML file you can open in any browser — or share with your team.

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

Long SQL queries (especially CTE-heavy ones) are hard to reason about as a whole. Existing tools either require a live database connection (EXPLAIN plans), are tied to specific frameworks (dbt lineage), or are too low-level (AST parse trees).

The core insight: **CTEs are the "functions" of SQL.** Just like a software engineer traces a call graph to understand a codebase, a data engineer can trace a CTE dependency DAG to understand a query. dbt proves this works at the model level — this skill does it inside a single `.sql` file, with zero infrastructure.

The single-file HTML constraint is intentional: one file means zero setup, instant sharing, works offline, and can be committed to a repo alongside the query it documents.

---

## The Process (4 Phases)

### Phase 1: SQL Analysis

Parse the SQL query using LLM understanding (no parser library needed — Claude parses CTEs reliably). Extract:

**What to extract:**
- All **source tables** referenced (FROM, JOIN targets that aren't CTEs)
- All **CTEs** — name, full SQL body, position in the chain
- The **final SELECT** — the main output query
- **Dependency edges** — which CTE references which other CTE or source table
- **Column lineage** — which columns flow from source → through CTEs → to final output, structured as `{ inputs, transform, output, reason? }` mappings. `transform` must be the **full SQL expression** that produces the output column (e.g. `SUM(fo.amount)`, `first_name || ' ' || last_name`, the complete `CASE…END` block) — never just a function name like `SUM()`. Use `null` for plain pass-throughs. Populate `reason` only for non-trivial transformations where the business intent isn't obvious from the expression alone.
- **Subqueries** — classify each by location and handle differently (see Gotchas for full rules):
  - `FROM (...)` subquery → **pseudo-node** in the DAG; draw edges from every table it references
  - Scalar subquery in `SELECT` → **no node**; dashed `type:'correlated'` edge from referenced table; full expression in `transform`; risk flag on parent
  - `WHERE IN / EXISTS (...)` → **no node**; dashed `type:'filter_dep'` edge from referenced table; no new columns

**Build the dependency graph internally:**
```
Source tables → CTE layer 1 → CTE layer 2 → ... → Final output
```

Every CTE becomes a node. Every FROM reference becomes a directed edge. FROM subqueries become pseudo-nodes. Scalar/filter subqueries become dashed edges. Source tables are root nodes. The final SELECT is the terminal node.

### Phase 2: Node Annotation

For each node in the graph, produce a structured annotation:

```
Node: customer_totals (CTE #2)
─────────────────────────────
Type:             aggregate_cte
Purpose:          Aggregate total spend per customer for current month
Input from:       raw_orders (CTE #1)
Column mappings:
  [customer_id]           → (pass-through)  → customer_id
  [amount]                → SUM()           → total_spend
    reason: "Lifetime spend across completed orders, used for tier classification"
Key operation:    GROUP BY + SUM()
Business meaning: "One row per customer, with their total order value"
Risk flags:       ⚠ NULL customer_id rows will be dropped by GROUP BY
```

**Node type classification:**

| Type            | Color              | When to assign                                                                                                                 |
| --------------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| `source_table`  | Blue (`#2A7B9B`)   | Raw tables/views referenced in FROM/JOIN that are not CTEs                                                                     |
| `filter_cte`    | Green (`#2D8B55`)  | CTEs that primarily filter rows (WHERE-heavy, minimal column changes)                                                          |
| `transform_cte` | Yellow (`#D4A843`) | CTEs that reshape, enrich, or add calculated columns — JOINs to bring in new columns, CASE expressions, string ops, type casts |
| `aggregate_cte` | Orange (`#D97B3F`) | CTEs that GROUP BY, use window functions, or aggregate                                                                         |
| `final_output`  | Purple (`#7B6DAA`) | The main SELECT / terminal query                                                                                               |

**Risk flag detection — check each node for:**
- ⚠ **LEFT JOIN data loss** — LEFT JOIN where downstream logic doesn't handle NULLs
- ⚠ **Fan-out risk** — JOIN on non-unique key could multiply rows
- ⚠ **NULL propagation** — NULLable columns flowing through aggregations without COALESCE
- ⚠ **Missing GROUP BY columns** — SELECT columns not in GROUP BY or aggregate functions
- ⚠ **Implicit type coercion** — JOIN on columns with potentially mismatched types
- ⚠ **DISTINCT as dedup smell** — DISTINCT that may mask upstream fan-out instead of fixing it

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

4. **Summary header** — at the top of the page: query title (auto-generated or user-provided), business-level one-liner of what the query produces, node count, and a color legend for node types.

5. **Polish** — transitions, responsive layout (panel below graph on mobile), keyboard navigation (Escape to close panel), subtle animations.

**Critical implementation rules:**
- The file must be completely self-contained (only external: Google Fonts CDN + Cytoscape.js CDN + dagre layout CDN)
- CDN links: `https://unpkg.com/cytoscape@3/dist/cytoscape.min.js` and `https://unpkg.com/cytoscape-dagre@2/cytoscape-dagre.js` and `https://unpkg.com/dagre@0.8/dist/dagre.min.js`
- Side panel uses `position: fixed` on desktop, slides in from the right
- Wrap all JS in an IIFE
- SQL code blocks use `white-space: pre-wrap` — no horizontal scrollbars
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

For each node, showing "columns in" and "columns out" is essential — it's the implicit interface between CTEs. If a CTE receives 10 columns and outputs 3, that's a significant reshape the user should understand at a glance.

### One Node, One Responsibility

Help the user see each CTE as a self-contained unit with a single job. The annotation should make each node understandable in isolation, while the graph shows how they compose.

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

**Naming hierarchy for unnamed FROM subqueries:**
1. Has alias → use alias as-is
2. No alias, single source table → `subq_<table>`
3. No alias, multiple source tables (JOINs) → `subq_<first_table>_<second_table>`
4. If more than 2 tables → `subq_<first_table>_joined`

### Self-Referencing CTEs (Recursive)
Recursive CTEs (WITH RECURSIVE) reference themselves. Handle these by marking the node with a self-loop edge and a "recursive" badge. Annotate the base case vs recursive case.

### UNION ALL CTEs
CTEs that UNION ALL multiple branches should be annotated with each branch described separately. Show which source feeds each branch.

### Cytoscape.js Layout Issues
If the graph has many nodes (10+), dagre layout can get crowded. Set appropriate `rankSep` and `nodeSep` spacing. For very large graphs (20+ nodes), consider using `rankDir: 'TB'` (top-to-bottom) instead of `'LR'` (left-to-right), and enable the user to toggle between layouts.

### Side Panel Z-Index
The side panel must sit above the graph canvas. Use `z-index: 100` on the panel and ensure click events on the panel don't propagate to the graph (stop propagation).

### SQL Dialect Variations
Handle both standard SQL and BigQuery-specific syntax (backtick-quoted tables like `` `project.dataset.table` ``, STRUCT types, UNNEST, ARRAY_AGG with WITHIN GROUP). Don't fail on dialect-specific syntax — annotate what you can and flag unknown constructs.

---

## Reference Files

The `references/` directory contains detailed implementation specs. Read them when you reach Phase 3:

- **`references/design-system.md`** — Complete CSS custom properties, color palette (with node type colors), typography scale, spacing, shadows, animations, layout tokens for the graph + side panel.
- **`references/interactive-elements.md`** — Implementation patterns for: Cytoscape.js DAG graph, side panel, node type legend, risk flag badges, summary header, SQL code blocks, column lists.
- **`references/sql-syntax-highlighting.md`** — CSS classes and color assignments for SQL syntax tokens: keywords, functions, strings, numbers, comments, table/column identifiers.
