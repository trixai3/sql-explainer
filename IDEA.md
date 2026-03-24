## Goal

Build an agent skill (`sql-explain`) that helps data engineers understand the logic behind long, complex SQL queries — in an interactive, visual, and business-readable way. Zero infrastructure required.

## Problem

Long SQL queries (especially CTE-heavy ones) are hard to reason about as a whole. Existing tools either require a live database connection (EXPLAIN plans), are tied to specific frameworks ([[dbt]] lineage), or are too low-level (AST parse trees). There's a gap for a **portable, shareable, single-query logic explainer**.

## The Core Analogy

```
Software Engineering → API call graph / React component tree
SQL                  → CTE dependency DAG inside a single query
```

[[dbt]] proves this works at the model level. This skill does it inside a single `.sql` file — no dbt, no DB connection needed.

## What Data Engineers Want to Know

For any unfamiliar SQL, the key questions are:

| Question | Why It Matters |
|---|---|
| What does each CTE produce? | CTEs are the "functions" of SQL — understand each unit before the whole |
| Where does the data come from? | Source tables, views, upstream models |
| What is being filtered? | WHERE/HAVING conditions define dataset scope |
| What is the join strategy? | INNER vs LEFT JOIN determines data loss risk |
| What is being calculated? | Window functions, aggregations, CASE logic |
| What does the final output look like? | Shape — column names, grain, cardinality |
| What is the business intent? | "This produces a customer-level monthly spend summary" |
| What could go wrong? | Fan-out joins, NULL propagation, non-unique key joins |

## Output Format: Self-Contained HTML with Cytoscape.js

**Why HTML:**
- Zero dependencies for viewer (open in browser)
- Fully interactive — click, expand, pan, zoom
- Shareable — paste to colleague, commit to repo, put in docs
- Same UX as opening dbt docs, but for a single query

**Visualization pattern:**

```
[Source Tables] → [CTE Layer 1] → [CTE Layer 2] → [Final Output]
  orders            raw_orders      agg_by_cust     ranked_customers
  customers         (filtered)      (grouped)        (top 10)

Click any node → resizable side panel expands with tabs:
  - Tab 1: Overview & SQL (Purpose, Business Meaning, fully formatted SQL)
  - Tab 2: Column Lineage (Searchable data table of source → target columns and transformations)
  - Tab 3: Risk Flags (e.g. LEFT JOIN data loss, NULL propagation)
```

**Technology:** [[Cytoscape.js]] (purpose-built for node-edge DAGs, used by dbt docs)

## Node Annotation Schema

For each node in the graph:

```
Node: customer_totals (CTE #2)
─────────────────────────────
Purpose:          Aggregate total spend per customer for current month
Input from:       raw_orders (CTE #1)
Columns used:     customer_id, amount
Columns output:   customer_id, total_spend
Key operation:    GROUP BY + SUM()
Business meaning: "One row per customer, with their total order value"
Risk flags:       ⚠ NULL customer_id rows will be dropped by GROUP BY
```

## Node Types (Color-Coded)

| Type | Color | Description |
|---|---|---|
| `source_table` | Blue | Raw tables/views referenced |
| `filter_cte` | Green | CTEs that primarily filter rows |
| `transform_cte` | Yellow | CTEs that reshape or enrich data |
| `aggregate_cte` | Orange | CTEs that GROUP BY or window-aggregate |
| `final_output` | Purple | The main SELECT |

## Skill Workflow

```
Input:
  Paste SQL inline or provide file path
  Optional: DDL / column descriptions for richer schema context

Step 1 — Parse SQL structure (LLM-based, no parser library needed)
  Extract: source tables, CTEs (name + body), final SELECT
  Build: dependency graph (which CTE references which)

Step 2 — Annotate each layer
  For each node: purpose, columns in/out, operation type, risk flags, business meaning

Step 3 — Classify node types
  source_table | filter_cte | transform_cte | aggregate_cte | final_output

Step 4 — Generate self-contained HTML
  Cytoscape.js DAG graph
  Click-to-expand resizable side panel per node with Tabbed navigation
  Searchable Column Mapping Table
  Color-coded by node type
  Full SQL shown in syntax-highlighted code block per node

Step 5 — Output
  Save as sql_explain_<timestamp>.html
  Auto-open in browser
```

## Scope Decisions

| Decision | Choice |
|---|---|
| Visualization | Self-contained HTML (Cytoscape.js DAG) |
| SQL parsing | LLM-based (Claude parses CTEs reliably) |
| Schema context | Optional — user can paste DDL for richer column-type info |
| SQL dialect | Generic SQL + BigQuery as primary targets |
| Risk flags | Yes — NULL join risk, fan-out, missing GROUP BY columns |
| Output | HTML file, auto-opened in browser |
| Audience | Data engineers reading unfamiliar production SQL |

## Why This Is Different From Existing Tools

| Tool | Gap |
|---|---|
| dbt lineage graph | Only works with dbt models, not raw SQL |
| EXPLAIN plan visualizers | Need live DB connection; show performance, not logic |
| DbVisualizer / DataGrip | GUI tools, not portable, not shareable |
| SQL parse tree | Too low-level (AST nodes), not business-readable |
| **sql-explain skill** | Business-readable, portable HTML, zero infrastructure |

## References

- [SQL Visualisation Guide – Query Diagrams, Lineage & ERD](https://sonra.io/sql-visualisation-guide/)
- [Interactive Graph Visualization – SQLDeps](https://sqldeps.readthedocs.io/en/latest/user-guide/visualization/)
- [dbt Lineage Graph Explained](https://medium.com/@likkilaxminarayana/16-dbt-lineage-graph-explained-296fc77e6bbe)
- [Graph Launcher and Visualization – dbt-docs](https://deepwiki.com/dbt-labs/dbt-docs/3.4-graph-launcher-and-visualization)
- [Visualizing SQL Execution Plans – GreptimeDB](https://greptime.com/blogs/2025-04-22-greptimedb-dashboard-visualizing)
- [The Best SQL Clients for Explain/Query Plan Visualization (2026)](https://www.dbvis.com/thetable/the-best-sql-clients-for-explainquery-plan-visualization-2026/)
