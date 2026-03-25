# SQL Explainer

An agent skill that transforms complex SQL queries into interactive, visual HTML explainers.

Open these first:
- `examples/multi-source-aggregation-demo.html`
- `examples/customer-health-pipeline-demo.html`

## What it does

Given a SQL query (pasted inline or from a `.sql` file), this skill:
1. Parses CTEs, source tables, and the final output
2. Builds a CTE dependency DAG
3. Annotates each node with business meaning, columns in/out, and risk flags
4. Generates a self-contained HTML file with an interactive Cytoscape.js graph

## Skill structure

```
sql-explainer/
├── SKILL.md                              # Main skill instructions
├── IDEA.md                               # Original design spec
├── CLAUDE.md                             # This file
├── examples/
│   ├── multi-source-aggregation-demo.html
│   └── customer-health-pipeline-demo.html
├── tests/
│   ├── test-cases.md                     # Validation spec and fixtures
│   └── *.sql / *.html                    # Sample SQL inputs and generated outputs
└── references/
    ├── design-system.md                  # CSS tokens, colors, typography, layout
    ├── interactive-elements.md           # Cytoscape DAG, side panel, UI patterns
    └── sql-syntax-highlighting.md        # SQL keyword highlighting scheme
```