---
name: sql-explainer
description: "Explain or visualize unfamiliar SQL as a shareable HTML DAG with CTE flow, lineage, business meaning, and risk flags."
---

# SQL Explainer

Transform any complex SQL — queries, DML statements, stored procedures, multi-statement scripts — into an interactive, visual HTML explainer. The output is a single HTML file that shows the SQL's logic as an interactive DAG — with color-coded nodes for CTEs, source tables, and write targets, click-to-expand annotations, business-level explanations, and risk flags. For procedures and audited pipelines, separate the **main data path** from **run-control / audit bookkeeping** so the artifact stays readable. By default the file may load fonts and graph libraries from CDNs, so it is portable for sharing but not fully offline unless the user asks for offline mode.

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

**They are NOT looking for:**
- SQL tutorials or syntax explanations
- EXPLAIN plan / query performance analysis (that requires a live DB)
- dbt lineage (that requires a dbt project)
- ERD / table relationship diagrams (that's a different tool)

## Why This Approach Works

Long SQL — CTE-heavy queries, multi-step DML pipelines, stored procedures with control flow — is hard to reason about as a whole. Existing tools either require a live database connection (EXPLAIN plans), are tied to specific frameworks (dbt lineage), or are too low-level (AST parse trees).

The core insight: **the composable unit depends on the SQL type.** For queries, CTEs are the "functions" — trace their dependency DAG like a call graph. For DML (INSERT...SELECT, MERGE, CREATE TABLE AS), the read-side CTE/join graph flows into a **write target** — the terminal node is a table being written, not a SELECT. For stored procedures and scripts, **statements are the units** — each executable SQL step becomes a node, and the DAG shows how data flows from sources through transformations to write targets, with control flow (IF/ELSE, loops) as annotations on the graph.

dbt proves DAG visualization works at the model level — this skill does it inside a single `.sql` file, with zero infrastructure, for queries, DML, and procedures alike.

---

## The Process (3 Steps)

### Step 1: Analyze the SQL (subagent)

Invoke a subagent using the prompt in `sql-analyzer.md`. Pass it:
- The raw SQL text
- Any dialect hint from the user or file header

The analyzer returns structured JSON with `metadata`, `nodes[]`, and `edges[]`. Each node should also be tagged with `lane: 'data' | 'ops'` so the renderer can keep operational bookkeeping out of the main path by default. See `sql-analyzer.md` for the full JSON contract and all analysis rules.

**Decision gate after analysis:**
- If `metadata.simpleQuery` is `true` (simple read-only SELECT, no joins/windows/CTEs), return a concise **text explanation** instead of HTML — unless the user explicitly asked for the artifact.
- If `metadata.parseGaps` is non-empty, mention the gaps to the user before proceeding.
- Otherwise, proceed to Step 2.

### Step 2: Build the HTML

Generate a single HTML file with embedded CSS and JavaScript using the analysis JSON. Read these references for implementation patterns:

- **`references/design-system.md`** — CSS custom properties, color palette, typography scale, spacing, shadows, animations, layout tokens
- **`references/interactive-elements.md`** — Cytoscape.js DAG, side panel, node type legend, risk badges, summary header, SQL code blocks, column lineage table, key points rendering
- **`references/sql-syntax-highlighting.md`** — CSS classes and colors for SQL syntax tokens

**Build order:**

1. **HTML shell** — page structure with graph container (left/main area), side panel (right, initially collapsed), and graph controls. Include Cytoscape.js from CDN, Google Fonts link, all CSS, a summary header, and a `Show Ops` control whenever `lane: 'ops'` nodes exist.

2. **Cytoscape.js DAG** — render the primary graph from `lane: 'data'` nodes first. Use the `dagre` layout (hierarchical, left-to-right or top-to-bottom). Color nodes by type. Style edges by type (solid for data-flow, dashed for correlated/filter_dep/control_dep). If `lane: 'ops'` nodes exist:
   - Default first view shows only data-lane nodes and edges so the graph reads as `main path only`
   - Render a `Show Ops (N)` toggle only when ops nodes exist
   - Expanded mode reveals all nodes and edges, but layouts data-lane and ops-lane subsets independently
   - In expanded mode, call the `dagre` library directly (not `cytoscape-dagre`) to run two passes, then shift the ops band below data for `LR` or to the right for `TB`
   - Add a labeled Cytoscape background rectangle behind the ops band, and keep cross-lane edges visible without letting them influence the dagre ranking

3. **Side panel** — clicking any node opens a tabbed side panel with data from that node's JSON. Three tabs:
   - **Overview & SQL**: type badge, What (data logic), Why (business meaning), key points (rendered as label chips), operation badge (for target nodes), MERGE branches (for MERGE nodes), full syntax-highlighted SQL
   - **Columns (N)**: searchable column lineage table from `columnMappings` or `columnsOut`
   - **Risks (N)**: risk flag badges from `risks[]` — tab only appears when risks exist
   The panel has a drag handle on its left edge. Clicking the graph background closes the panel.

4. **Summary header** — from `metadata`: title, summary one-liner, node/edge/risk counts, and, when relevant, an ops indicator such as `main path only` / `ops expanded`.

5. **Polish** — transitions, responsive layout (panel below graph on mobile), keyboard navigation (Escape to close panel), subtle animations.

**Critical implementation rules:**
- The output must be a single HTML file. By default it may load Google Fonts and graph libraries from CDNs.
- CDN links: `https://unpkg.com/cytoscape@3/dist/cytoscape.min.js` and `https://unpkg.com/cytoscape-dagre@2/cytoscape-dagre.js` and `https://unpkg.com/dagre@0.8/dist/dagre.min.js`
- If the user explicitly asks for offline mode, inline or vendor the JS libraries and fall back to local/system fonts.
- Use `node.lane` from the analyzer when present. If it is missing, infer it conservatively:
  - `data`: source tables, CTEs, temp/materialized intermediates, stage/final write targets
  - `ops`: guards, row-count captures, audit inserts, skip/failure bookkeeping
- When `ops` nodes exist, the default first view should prioritize `lane: 'data'`. Audit/count/branch nodes should not be interwoven into the center of the main DAG.
- In data-only mode, exclude ops nodes and any cross-lane edges from the graph entirely. Do not create a fake cluster node.
- In expanded mode, run two independent dagre passes and vertically stack the results for `LR` or horizontally stack them for `TB`.
- In expanded mode, keep cross-lane edges in Cytoscape so they render between bands, but exclude them from both dagre passes.
- In expanded mode, draw a labeled Cytoscape background node behind the ops band instead of using CSS overlays.
- Side panel uses `position: fixed` on desktop, slides in from the right
- Wrap all JS in an IIFE
- SQL code blocks use `white-space: pre-wrap` — no horizontal scrollbars
- SQL syntax highlighting must preserve the exact SQL text. Tokenize raw SQL first, then restore placeholders — never run regex over HTML from earlier passes.
- For `source_table` nodes, the SQL tab shows a comment-style preview with relation name and discovered columns.
- For `target_table` nodes, show the most useful terminal SQL. When upstream CTEs are already separate nodes, show only the final SELECT/write statement — not the full `WITH ...` wrapper.
- For pseudo-nodes with `isSubquery: true`, replace `CTE` with `Subquery` in every user-facing type label.
- Node tooltip on hover shows name + type; full detail on click in side panel
- Graph should auto-fit to container on load with `cy.fit()` and appropriate padding

### Step 3: Output & Open

Save the file as `sql_explain_<timestamp>.html` in the current directory and auto-open in the browser. Timestamp format: `YYYYMMDD_HHmmss`.

Walk the user through what was generated: node count, notable risk flags, and how to interact (click nodes, pan/zoom, etc.).

---

## Content Philosophy

### What → Why → Key Points

Every node follows the same structure: **What** explains the data logic in one sentence, **Why** explains the business meaning in one sentence, **Key Points** list the specific data decisions. Lead with clear, concise language — "Aggregates completed orders to one row per customer with lifetime spend" — not "Uses GROUP BY with SUM aggregate function."

### Risk Flags Are First-Class

Risk flags are not afterthoughts — they're one of the most valuable outputs. A data engineer looking at unfamiliar SQL wants to know: "Where could this query silently produce wrong results?" Highlight risks prominently with warning icons and clear explanations of the consequence.

### Separate Data Flow From Run Bookkeeping

For stored procedures, the main question is usually: "How does data move from source to target?" Audit logging, row counts, success/failure branches, and transaction control matter, but they are secondary. Keep those nodes available without letting them fragment the main visual story. The default view should answer the data-flow question first; the ops view should answer the run-control question second.

### Show the SQL, Annotate the Logic

The side panel shows the exact SQL for each node — unmodified, syntax-highlighted. Below the SQL, show the plain-English annotation. Never modify or trim the SQL.

### Columns Are the Data Contract

For each node, showing "columns in" and "columns out" is essential — it's the implicit interface between CTEs, and the write contract for target tables. For DML targets, the columns show what's being written and from where.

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

## Rendering Gotchas

### Cytoscape.js Layout Issues
If the graph has many nodes (10+), dagre layout can get crowded. Set appropriate `rankSep` and `nodeSep` spacing. For very large graphs (20+ nodes), consider using `rankDir: 'TB'` (top-to-bottom) instead of `'LR'` (left-to-right), and enable the user to toggle between layouts.

### Side Panel Z-Index
The side panel must sit above the graph canvas. Use `z-index: 100` on the panel and ensure click events on the panel don't propagate to the graph (stop propagation).
