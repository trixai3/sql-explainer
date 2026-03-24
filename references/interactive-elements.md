# Interactive Elements Reference

Implementation patterns for every interactive element type used in SQL Explainer output HTML. These patterns are meant to be composed into a single self-contained HTML file.

## Table of Contents
1. [Cytoscape.js DAG Graph](#cytoscapejs-dag-graph)
2. [Side Panel](#side-panel)
3. [Node Type Legend](#node-type-legend)
4. [Summary Header](#summary-header)
5. [SQL Code Block](#sql-code-block)
6. [Column Mapper (Bipartite)](#column-mapper-bipartite)
7. [Risk Flag Badges](#risk-flag-badges)
8. [Tooltips](#tooltips)
9. [Layout Controls](#layout-controls)

---

## Cytoscape.js DAG Graph

The core visualization. Renders CTEs, source tables, and the final output as nodes in a directed acyclic graph. Edges represent data dependencies (which CTE references which).

**CDN links (put in `<head>`):**
```html
<script src="https://unpkg.com/cytoscape@3/dist/cytoscape.min.js"></script>
<script src="https://unpkg.com/dagre@0.8/dist/dagre.min.js"></script>
<script src="https://unpkg.com/cytoscape-dagre@2/cytoscape-dagre.js"></script>
```

**HTML:**
```html
<div class="graph-container" id="graph-container">
  <div id="cy"></div>
</div>
```

**JS — Initialize Cytoscape:**
```javascript
(function() {
  // Register dagre layout
  cytoscape.use(cytoscapeDagre);

  const cy = cytoscape({
    container: document.getElementById('cy'),

    elements: {
      nodes: [
        // Source tables — no columnMappings, just columnsOut (no transformation)
        { data: { id: 'orders', label: 'orders', type: 'source_table', purpose: '...', sql: '...', columnsOut: ['order_id', 'customer_id', 'amount', 'status'], businessMeaning: '...', risks: [] } },
        { data: { id: 'customers', label: 'customers', type: 'source_table', purpose: '...', sql: '...', columnsOut: ['id', 'first_name', 'last_name'], businessMeaning: '...', risks: [] } },

        // CTEs — columnMappings: array of { inputs: string[], transform: string|null, output: string }
        // transform: null = pass-through; string = operation label (e.g. 'SUM()', 'CONCAT()', 'CASE')
        // inputs: [] = new computed column with no single source (e.g. CURRENT_DATE())
        { data: { id: 'raw_orders', label: 'raw_orders', type: 'filter_cte', purpose: '...', sql: '...', columnMappings: [
          { inputs: ['order_id'], transform: null, output: 'order_id' },
          { inputs: ['customer_id'], transform: null, output: 'customer_id' },
          { inputs: ['amount'], transform: null, output: 'amount' },
        ], businessMeaning: '...', risks: [...] } },
        { data: { id: 'agg_by_cust', label: 'agg_by_cust', type: 'aggregate_cte', purpose: '...', sql: '...', columnMappings: [
          { inputs: ['customer_id'], transform: null, output: 'customer_id' },
          { inputs: ['amount'], transform: 'SUM()', output: 'total_spend' },
          { inputs: ['first_name', 'last_name'], transform: 'CONCAT()', output: 'full_name' },
          { inputs: [], transform: 'CURRENT_DATE()', output: 'run_date' },
        ], businessMeaning: '...', risks: [...] } },

        // Final output
        { data: { id: 'final', label: 'Final Output', type: 'final_output', purpose: '...', sql: '...', columnMappings: [...], businessMeaning: '...', risks: [...] } },
      ],
      edges: [
        { data: { source: 'orders', target: 'raw_orders' } },
        { data: { source: 'raw_orders', target: 'agg_by_cust' } },
        { data: { source: 'customers', target: 'agg_by_cust' } },
        { data: { source: 'agg_by_cust', target: 'final' } },
      ]
    },

    style: [
      // --- BASE NODE STYLE ---
      {
        selector: 'node',
        style: {
          'label': 'data(label)',
          'text-valign': 'center',
          'text-halign': 'center',
          'color': '#fff',
          'font-family': '"JetBrains Mono", monospace',
          'font-size': '12px',
          'font-weight': 500,
          'text-wrap': 'wrap',
          'text-max-width': '120px',
          'width': 'label',
          'height': 40,
          'padding': '16px',
          'shape': 'roundrectangle',
          'border-width': 0,
          'text-outline-width': 0,
          'transition-property': 'border-width, border-color, overlay-opacity',
          'transition-duration': '0.15s',
        }
      },

      // --- NODE TYPES ---
      {
        selector: 'node[type="source_table"]',
        style: { 'background-color': '#2A7B9B' }
      },
      {
        selector: 'node[type="filter_cte"]',
        style: { 'background-color': '#2D8B55' }
      },
      {
        selector: 'node[type="transform_cte"]',
        style: { 'background-color': '#D4A843' }
      },
      {
        selector: 'node[type="aggregate_cte"]',
        style: { 'background-color': '#D97B3F' }
      },
      {
        selector: 'node[type="final_output"]',
        style: { 'background-color': '#7B6DAA' }
      },

      // --- SELECTED STATE ---
      {
        selector: 'node:selected',
        style: {
          'border-width': 3,
          'border-color': '#2C2A28',
          'overlay-opacity': 0,
        }
      },

      // --- HOVER STATE ---
      {
        selector: 'node:active',
        style: {
          'overlay-opacity': 0.08,
          'overlay-color': '#2A7B9B',
        }
      },

      // --- EDGES ---
      {
        selector: 'edge',
        style: {
          'width': 2,
          'line-color': '#C5BFB6',
          'target-arrow-color': '#C5BFB6',
          'target-arrow-shape': 'triangle',
          'curve-style': 'bezier',
          'arrow-scale': 1.2,
          'opacity': 0.7,
          'transition-property': 'line-color, target-arrow-color, opacity, width',
          'transition-duration': '0.15s',
        }
      },

      // --- EDGE HIGHLIGHT (connected to selected node) ---
      {
        selector: 'edge.highlighted',
        style: {
          'line-color': '#2A7B9B',
          'target-arrow-color': '#2A7B9B',
          'opacity': 1,
          'width': 3,
        }
      },

      // --- DIMMED (nodes/edges not connected to selection) ---
      {
        selector: '.dimmed',
        style: {
          'opacity': 0.25,
        }
      },
    ],

    layout: {
      name: 'dagre',
      rankDir: 'LR',          // left-to-right flow
      nodeSep: 60,            // vertical spacing between nodes
      rankSep: 100,           // horizontal spacing between layers
      padding: 40,
      animate: true,
      animationDuration: 300,
    },

    // Interaction settings
    minZoom: 0.3,
    maxZoom: 3,
    wheelSensitivity: 0.3,
    boxSelectionEnabled: false,
    selectionType: 'single',
  });

  // Fit graph to viewport on load
  cy.ready(() => {
    cy.fit(40);
  });

  // --- CLICK HANDLER: open side panel ---
  cy.on('tap', 'node', function(evt) {
    const node = evt.target;
    openSidePanel(node.data());

    // Highlight connected edges
    cy.elements().removeClass('highlighted dimmed');
    const connected = node.connectedEdges().union(
      node.connectedEdges().connectedNodes()
    ).union(node);
    cy.elements().not(connected).addClass('dimmed');
    node.connectedEdges().addClass('highlighted');
  });

  // --- CLICK BACKGROUND: close panel ---
  cy.on('tap', function(evt) {
    if (evt.target === cy) {
      closeSidePanel();
      cy.elements().removeClass('highlighted dimmed');
    }
  });

  // --- KEYBOARD: Escape to close ---
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeSidePanel();
      cy.elements().removeClass('highlighted dimmed');
    }
  });

  // Expose cy for layout toggle
  window._cy = cy;
})();
```

---

## Side Panel

The detail panel that slides in from the right when a node is clicked. Shows structured annotation for that node.

**HTML:**
```html
<aside class="side-panel" id="side-panel">
  <div class="side-panel-content">
    <button class="panel-close" onclick="closeSidePanel()" aria-label="Close panel">&times;</button>

    <div class="panel-header">
      <span class="node-type-badge" id="panel-type-badge">source_table</span>
      <h2 class="panel-node-name" id="panel-node-name">orders</h2>
      <p class="panel-purpose" id="panel-purpose">Raw orders table from production database</p>
    </div>

    <div class="panel-section">
      <h3 class="panel-section-title">💼 Business Meaning</h3>
      <p class="panel-business" id="panel-business">One row per order placed by a customer</p>
    </div>

    <div class="panel-section">
      <h3 class="panel-section-title">🔗 Column Lineage</h3>
      <div class="col-mapper" id="panel-col-mapper"></div>
    </div>

    <div class="panel-section" id="panel-risks-section" style="display:none">
      <h3 class="panel-section-title">⚠️ Risk Flags</h3>
      <div class="risk-flags" id="panel-risks"></div>
    </div>

    <div class="panel-section">
      <h3 class="panel-section-title">🔍 SQL</h3>
      <pre class="sql-block"><code id="panel-sql"></code></pre>
    </div>
  </div>
</aside>
```

**CSS:**
```css
.panel-close {
  position: absolute;
  top: var(--space-4);
  right: var(--space-4);
  background: none;
  border: none;
  font-size: var(--text-2xl);
  color: var(--color-text-muted);
  cursor: pointer;
  width: 36px;
  height: 36px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--radius-sm);
  transition: background var(--duration-fast), color var(--duration-fast);
}
.panel-close:hover {
  background: var(--color-border-light);
  color: var(--color-text);
}

.panel-header {
  margin-bottom: var(--space-6);
  padding-bottom: var(--space-6);
  border-bottom: 1px solid var(--color-border);
}
.panel-node-name {
  font-family: var(--font-display);
  font-size: var(--text-xl);
  font-weight: 700;
  margin: var(--space-2) 0;
  color: var(--color-text);
}
.panel-purpose {
  font-size: var(--text-base);
  color: var(--color-text-secondary);
  margin: 0;
  line-height: var(--leading-normal);
}

.panel-section {
  margin-bottom: var(--space-6);
}
.panel-section-title {
  font-family: var(--font-display);
  font-size: var(--text-sm);
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--color-text-muted);
  margin: 0 0 var(--space-3) 0;
}
.panel-business {
  font-size: var(--text-base);
  font-style: italic;
  color: var(--color-text);
  margin: 0;
  padding: var(--space-3) var(--space-4);
  background: var(--color-accent-light);
  border-radius: var(--radius-sm);
  border-left: 3px solid var(--color-accent);
}
```

**JS — open/close panel:**
```javascript
function openSidePanel(nodeData) {
  const panel = document.getElementById('side-panel');
  const container = document.getElementById('graph-container');

  // Type badge
  const badge = document.getElementById('panel-type-badge');
  badge.textContent = nodeData.type.replace(/_/g, ' ');
  badge.className = 'node-type-badge badge-' + nodeData.type;

  // Basic info
  document.getElementById('panel-node-name').textContent = nodeData.label;
  document.getElementById('panel-purpose').textContent = nodeData.purpose;
  document.getElementById('panel-business').textContent = nodeData.businessMeaning;

  // Column lineage
  const mapperContainer = document.getElementById('panel-col-mapper');
  if (nodeData.type === 'source_table') {
    // Source tables: just list output columns (no transformation to show)
    mapperContainer.innerHTML = `<div class="col-source-list">${
      (nodeData.columnsOut || []).map(c => `<span class="col-chip col-chip-out">${c}</span>`).join('')
    }</div>`;
  } else {
    renderColumnMapper(nodeData.columnMappings || [], mapperContainer);
  }

  // Risk flags
  const risksSection = document.getElementById('panel-risks-section');
  const risksContainer = document.getElementById('panel-risks');
  if (nodeData.risks && nodeData.risks.length > 0) {
    risksSection.style.display = 'block';
    risksContainer.innerHTML = nodeData.risks.map(r =>
      `<div class="risk-badge"><span class="risk-icon">⚠</span> ${r}</div>`
    ).join('');
  } else {
    risksSection.style.display = 'none';
  }

  // SQL
  document.getElementById('panel-sql').innerHTML =
    highlightSQL(nodeData.sql || '-- no SQL (source table)');

  // Show panel
  panel.classList.add('open');
  container.classList.add('panel-open');
}

function closeSidePanel() {
  document.getElementById('side-panel').classList.remove('open');
  document.getElementById('graph-container').classList.remove('panel-open');
}

function renderColumnList(columns) {
  if (columns.length === 0) return '<span class="no-columns">—</span>';
  return columns.map(col =>
    `<span class="column-chip">${col}</span>`
  ).join('');
}
```

---

## Node Type Legend

Color key shown in the bottom-left corner of the graph, identifying each node type.

**HTML:**
```html
<div class="node-legend">
  <div class="legend-item">
    <span class="legend-dot" style="background: var(--node-source)"></span>
    Source Table
  </div>
  <div class="legend-item">
    <span class="legend-dot" style="background: var(--node-filter)"></span>
    Filter CTE
  </div>
  <div class="legend-item">
    <span class="legend-dot" style="background: var(--node-transform)"></span>
    Transform CTE
  </div>
  <div class="legend-item">
    <span class="legend-dot" style="background: var(--node-aggregate)"></span>
    Aggregate CTE
  </div>
  <div class="legend-item">
    <span class="legend-dot" style="background: var(--node-final)"></span>
    Final Output
  </div>
</div>
```

**CSS:** See `design-system.md` → Node Legend section.

---

## Summary Header

The fixed header at the top showing query metadata and a business-level summary.

**HTML:**
```html
<header class="summary-header">
  <div class="summary-left">
    <h1 class="summary-title">SQL Explainer</h1>
    <span class="summary-divider">|</span>
    <span class="summary-description" id="summary-desc">Customer monthly spend ranking query</span>
  </div>
  <div class="summary-right">
    <span class="summary-stat">
      <span class="stat-number" id="stat-nodes">6</span> nodes
    </span>
    <span class="summary-stat">
      <span class="stat-number" id="stat-edges">5</span> edges
    </span>
    <span class="summary-stat">
      <span class="stat-number stat-warning" id="stat-risks">2</span> risks
    </span>
  </div>
</header>
```

**CSS:**
```css
.summary-title {
  font-family: var(--font-display);
  font-size: var(--text-lg);
  font-weight: 700;
  color: var(--color-accent);
  margin: 0;
}
.summary-divider {
  color: var(--color-border);
  margin: 0 var(--space-3);
}
.summary-description {
  font-size: var(--text-sm);
  color: var(--color-text-secondary);
  font-style: italic;
}
.summary-left {
  display: flex;
  align-items: center;
}
.summary-right {
  display: flex;
  gap: var(--space-5);
  margin-left: auto;
}
.summary-stat {
  font-family: var(--font-mono);
  font-size: var(--text-xs);
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--color-text-muted);
}
.stat-number {
  font-weight: 700;
  color: var(--color-text);
  font-size: var(--text-sm);
}
.stat-number.stat-warning {
  color: var(--color-warning);
}
```

---

## SQL Code Block

Syntax-highlighted SQL displayed in the side panel. Uses the highlighting scheme from `references/sql-syntax-highlighting.md`.

**HTML pattern:**
```html
<pre class="sql-block"><code>
<span class="sql-keyword">SELECT</span>
  c.customer_id,
  <span class="sql-function">SUM</span>(o.amount) <span class="sql-keyword">AS</span> total_spend
<span class="sql-keyword">FROM</span> raw_orders o
<span class="sql-keyword">INNER JOIN</span> customers c
  <span class="sql-keyword">ON</span> o.customer_id <span class="sql-operator">=</span> c.id
<span class="sql-keyword">WHERE</span> o.status <span class="sql-operator">=</span> <span class="sql-string">'completed'</span>
<span class="sql-keyword">GROUP BY</span> c.customer_id
</code></pre>
```

**CSS:**
```css
.sql-block {
  background: var(--color-bg-code);
  color: #CDD6F4;
  padding: var(--space-5);
  border-radius: var(--radius-md);
  font-family: var(--font-mono);
  font-size: var(--text-sm);
  line-height: var(--leading-code);
  overflow-x: hidden;
  white-space: pre-wrap;
  word-break: break-word;
  margin: 0;
}
```

See `references/sql-syntax-highlighting.md` for the full color scheme.

---

## Column Mapper (Bipartite)

Bipartite flow diagram showing how input columns map to output columns through a transformation. Rendered inside the side panel for all CTE nodes. Source tables show a simpler flat chip list instead (no transformation to show).

**Data shape** (per node in Cytoscape elements):
```javascript
// For CTEs:
columnMappings: [
  // pass-through — no reason needed
  { inputs: ['customer_id'], transform: null, output: 'customer_id' },
  // non-trivial: reason explains the business logic behind the transformation
  { inputs: ['amount'], transform: 'SUM()', output: 'total_spend',
    reason: 'Lifetime spend across all completed orders, used for tier classification' },
  // many-to-one with reason
  { inputs: ['first_name', 'last_name'], transform: 'CONCAT()', output: 'full_name',
    reason: 'Display name for customer-facing reports — legal name format' },
  // computed (no source column) — reason often helpful
  { inputs: [], transform: 'CURRENT_DATE()', output: 'run_date',
    reason: 'Snapshot date stamped on each row for incremental load tracking' },
  // simple type cast — no reason needed
  { inputs: ['created_at'], transform: 'DATE()', output: 'created_date' },
]
// reason is optional — only set for non-trivial transformations (multi-column combines,
// business formulas, CASE logic, window functions with specific partitioning intent).
// Never set for simple pass-throughs or trivial type casts.

// For source tables (no mapper, just chips):
columnsOut: ['order_id', 'customer_id', 'amount', 'status']
```

**HTML** (inside side panel):
```html
<div class="col-mapper" id="panel-col-mapper"></div>
```

**CSS:**
```css
/* Mapper container */
.col-mapper {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

/* Each mapping row: [inputs] [connector] [output] */
.col-map-row {
  display: grid;
  grid-template-columns: 1fr 80px 1fr;
  align-items: center;
  min-height: 28px;
}

/* Input side — right-aligned chips */
.col-map-lhs {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  align-items: flex-end;
}

/* Many-to-one: bracket on the right edge of lhs */
.col-map-many .col-map-lhs {
  border-right: 2px solid var(--color-border);
  padding-right: var(--space-2);
  border-radius: 0 4px 4px 0;
}

/* Output side — left-aligned */
.col-map-rhs {
  display: flex;
  align-items: center;
}

/* Center connector: label + horizontal arrow */
.col-map-mid {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  padding: 0 var(--space-2);
}
.col-map-label {
  font-family: var(--font-mono);
  font-size: 10px;
  color: var(--color-accent);
  white-space: nowrap;
  background: var(--color-accent-light);
  padding: 1px 6px;
  border-radius: var(--radius-full);
  max-width: 76px;
  overflow: hidden;
  text-overflow: ellipsis;
}
.col-map-arrow {
  width: 100%;
  height: 2px;
  background: var(--color-border);
  position: relative;
}
.col-map-arrow::after {
  content: '';
  position: absolute;
  right: -1px;
  top: -4px;
  border-left: 6px solid var(--color-border);
  border-top: 4px solid transparent;
  border-bottom: 4px solid transparent;
}

/* Column chips */
.col-chip {
  display: inline-block;
  padding: 2px var(--space-2);
  border-radius: var(--radius-full);
  font-family: var(--font-mono);
  font-size: var(--text-xs);
  border: 1px solid var(--color-border-light);
  background: var(--color-surface);
  color: var(--color-text);
}
.col-chip-out {
  border-color: var(--color-accent-muted);
}
.col-chip-computed {
  background: transparent;
  color: var(--color-text-muted);
  font-style: italic;
  border-style: dashed;
}

/* Reason annotation — shown only for non-trivial transformations */
.col-map-reason {
  grid-column: 1 / -1;
  font-size: var(--text-xs);
  font-style: italic;
  color: var(--color-text-muted);
  padding-left: calc(1fr + 80px); /* visually aligns under the output */
  margin-top: calc(-1 * var(--space-1));
}
.col-map-reason::before {
  content: '↳ ';
  color: var(--color-accent-muted);
}

/* Source table: flat chip list */
.col-source-list {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}
```

**JS — render function:**
```javascript
function renderColumnMapper(mappings, container) {
  if (!mappings || mappings.length === 0) {
    container.innerHTML = '<span style="color:var(--color-text-muted);font-style:italic;font-size:var(--text-sm)">No column mapping available</span>';
    return;
  }

  container.innerHTML = mappings.map(m => {
    const inputsHtml = m.inputs.length > 0
      ? m.inputs.map(i => `<span class="col-chip">${i}</span>`).join('')
      : `<span class="col-chip col-chip-computed">—</span>`;

    const labelHtml = m.transform
      ? `<span class="col-map-label" title="${m.transform}">${m.transform}</span>`
      : '';

    const manyClass = m.inputs.length > 1 ? ' col-map-many' : '';

    const reasonHtml = m.reason
      ? `<div class="col-map-reason">${m.reason}</div>`
      : '';

    return `
      <div class="col-map-row${manyClass}">
        <div class="col-map-lhs">${inputsHtml}</div>
        <div class="col-map-mid">
          ${labelHtml}
          <div class="col-map-arrow"></div>
        </div>
        <div class="col-map-rhs">
          <span class="col-chip col-chip-out">${m.output}</span>
        </div>
        ${reasonHtml}
      </div>`;
  }).join('');
}
```

---

## Risk Flag Badges

Visual warning indicators for potential query issues.

**CSS:**
```css
.risk-flags {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}
.risk-badge {
  display: flex;
  align-items: flex-start;
  gap: var(--space-2);
  padding: var(--space-3) var(--space-4);
  background: var(--color-warning-light);
  border: 1px solid rgba(212, 168, 67, 0.3);
  border-radius: var(--radius-sm);
  font-size: var(--text-sm);
  color: var(--color-text);
  line-height: var(--leading-normal);
}
.risk-icon {
  color: var(--color-warning);
  flex-shrink: 0;
  font-size: var(--text-base);
}

/* Severity variants */
.risk-badge.critical {
  background: var(--color-error-light);
  border-color: rgba(201, 59, 59, 0.3);
}
.risk-badge.critical .risk-icon {
  color: var(--color-error);
}
```

---

## Tooltips

Hover annotations for nodes in the graph (shown by Cytoscape's built-in tooltip or custom overlay).

**Custom tooltip (for graph area):**
```css
.graph-tooltip {
  position: fixed;
  background: var(--color-bg-code);
  color: #CDD6F4;
  padding: var(--space-2) var(--space-3);
  border-radius: var(--radius-sm);
  font-family: var(--font-mono);
  font-size: var(--text-xs);
  pointer-events: none;
  opacity: 0;
  transition: opacity var(--duration-fast);
  z-index: 200;
  box-shadow: var(--shadow-md);
  white-space: nowrap;
}
.graph-tooltip.visible {
  opacity: 1;
}
```

**JS — show tooltip on node hover:**
```javascript
const tooltip = document.createElement('div');
tooltip.className = 'graph-tooltip';
document.body.appendChild(tooltip);

cy.on('mouseover', 'node', function(evt) {
  const node = evt.target;
  const pos = evt.renderedPosition || evt.position;
  tooltip.textContent = node.data('label') + ' (' + node.data('type').replace(/_/g, ' ') + ')';
  tooltip.style.left = (pos.x + 15) + 'px';
  tooltip.style.top = (pos.y + 75) + 'px';   // offset for header
  tooltip.classList.add('visible');
});

cy.on('mouseout', 'node', function() {
  tooltip.classList.remove('visible');
});
```

---

## Layout Controls

Optional controls allowing users to switch between horizontal (LR) and vertical (TB) graph layouts, and re-fit the graph.

**HTML:**
```html
<div class="layout-controls">
  <button class="layout-btn active" onclick="setLayout('LR')" title="Left to Right">
    ⟶
  </button>
  <button class="layout-btn" onclick="setLayout('TB')" title="Top to Bottom">
    ⟱
  </button>
  <button class="layout-btn" onclick="fitGraph()" title="Fit to View">
    ⊞
  </button>
</div>
```

**CSS:**
```css
.layout-controls {
  position: fixed;
  bottom: var(--space-6);
  right: var(--space-6);
  display: flex;
  gap: var(--space-2);
  z-index: 40;
}
.layout-btn {
  width: 36px;
  height: 36px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  background: var(--color-surface);
  color: var(--color-text-secondary);
  cursor: pointer;
  font-size: var(--text-lg);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all var(--duration-fast);
  box-shadow: var(--shadow-sm);
}
.layout-btn:hover {
  border-color: var(--color-accent-muted);
  color: var(--color-accent);
}
.layout-btn.active {
  background: var(--color-accent);
  color: #fff;
  border-color: var(--color-accent);
}
```

**JS:**
```javascript
function setLayout(direction) {
  // Update active button
  document.querySelectorAll('.layout-btn').forEach(b => b.classList.remove('active'));
  event.target.classList.add('active');

  // Re-run layout
  window._cy.layout({
    name: 'dagre',
    rankDir: direction,
    nodeSep: 60,
    rankSep: 100,
    padding: 40,
    animate: true,
    animationDuration: 300,
  }).run();
}

function fitGraph() {
  window._cy.fit(40);
}
```

---

## Node Type Badge (Side Panel)

Small colored badge showing the node type in the side panel header.

**CSS:**
```css
.node-type-badge {
  display: inline-block;
  padding: var(--space-1) var(--space-3);
  border-radius: var(--radius-full);
  font-family: var(--font-mono);
  font-size: var(--text-xs);
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: #fff;
}
.badge-source_table    { background: var(--node-source); }
.badge-filter_cte      { background: var(--node-filter); }
.badge-transform_cte   { background: var(--node-transform); }
.badge-aggregate_cte   { background: var(--node-aggregate); }
.badge-final_output    { background: var(--node-final); }
```
