# SQL Explainer

An agent skill that transforms complex SQL — queries, DML, stored procedures — into interactive, visual HTML explainers.

## What it does

Given SQL (pasted inline or from a `.sql` file), this skill:
1. **Analyzes** (subagent) — parses CTEs, source tables, write targets, control flow; annotates each node with What/Why/Key Points, column lineage, and risk flags; returns structured JSON
2. **Builds HTML** (main agent) — renders the JSON as a self-contained HTML file with an interactive Cytoscape.js DAG, tabbed side panel, and searchable column lineage

## Skill structure

```
sql-explainer/                            # Skill root
├── SKILL.md                              # Orchestrator + HTML builder instructions
├── sql-analyzer.md                       # SQL analysis subagent prompt (Phase 1-2)
├── IDEA.md                               # Design ideas and concepts
├── UI_UX_IMPROVEMENTS.md                 # Planned UI/UX enhancements
├── CLAUDE.md                             # This file
├── scripts/
│   └── render_sql_explainer.py           # Deterministic HTML renderer
├── assets/
│   ├── sql_explainer_template.html       # Single-file HTML shell
│   ├── sql_explainer.css                 # Renderer-owned styles
│   └── sql_explainer.js                  # Renderer-owned interactivity
├── test-sqls/                            # 18 validation SQL files
└── tests/
    ├── test_render_sql_explainer.py       # Python unit tests
    ├── skill-refine.md                    # Iteration and refinement notes
    └── fixtures/
        ├── basic_analysis.json
        └── ops_analysis.json
```
