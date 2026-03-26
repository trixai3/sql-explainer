# Interactive Elements Reference

Implementation patterns for every interactive element type used in SQL Explainer output HTML. These patterns are meant to be composed into a single self-contained HTML file.

## Table of Contents
- [Interactive Elements Reference](#interactive-elements-reference)
  - [Table of Contents](#table-of-contents)
  - [Cytoscape.js DAG Graph](#cytoscapejs-dag-graph)
  - [Dual-Lane DAG (Data / Ops)](#dual-lane-dag-data--ops)
  - [Side Panel (Tabbed)](#side-panel-tabbed)
  - [Resizable Side Panel](#resizable-side-panel)
  - [Node Type Legend](#node-type-legend)
  - [Summary Header](#summary-header)
  - [SQL Code Block](#sql-code-block)
  - [Searchable Column Lineage Table](#searchable-column-lineage-table)
  - [Risk Flag Badges](#risk-flag-badges)
  - [Tooltips](#tooltips)
  - [Layout Controls](#layout-controls)
  - [Node Type Badge (Side Panel)](#node-type-badge-side-panel)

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
  function getDisplayNodeName(nodeData) {
    return nodeData.label;
  }

  // Register dagre layout
  cytoscape.use(cytoscapeDagre);

  const cy = cytoscape({
    container: document.getElementById('cy'),

    elements: {
      nodes: [
        // --- NODE DATA MODEL ---
        // Each node has: id, label, type, what, why, keyPoints[], sql, risks[]
        //   what:      string — one sentence describing what this node does to the data (logic-level)
        //   why:       string — one sentence explaining why this node exists (business meaning)
        //   keyPoints: array of { label: string, text: string } — 2-5 data decisions
        //              labels: 'Grain' | 'Filter' | 'Join' | 'Aggregation' | 'Derived' | 'Sort' | 'Note'
        //              Grain is mandatory on non-source nodes
        // For CTEs: + columnMappings[], sql (full CTE body)
        // For source_table: + columnsOut[] (no transformation)
        // For target_table: + operation, columnsOut[], mergeBranches[] (for MERGE)

        // Source tables — no columnMappings, just columnsOut
        { data: { id: 'orders', label: 'orders', type: 'source_table',
            what: 'Raw orders table from production database',
            why: 'Primary fact table for all order-based metrics',
            keyPoints: [],
            sql: null, columnsOut: ['order_id', 'customer_id', 'amount', 'status'], risks: [] } },
        { data: { id: 'customers', label: 'customers', type: 'source_table',
            what: 'Customer dimension table',
            why: 'Source of customer identity attributes for enrichment joins',
            keyPoints: [],
            sql: null, columnsOut: ['id', 'first_name', 'last_name'], risks: [] } },

        // CTEs — columnMappings: array of { inputs: string[], transform: string|null, output: string, reason?: string }
        // transform: null = pass-through; string = full SQL expression (e.g. 'SUM(amount)', 'CONCAT(first_name, last_name)')
        // inputs: [] = new computed column with no single source (e.g. CURRENT_DATE())
        { data: { id: 'raw_orders', label: 'raw_orders', type: 'filter_cte',
            what: 'Filters orders to completed status only',
            why: 'Excludes cancelled/pending orders so downstream metrics reflect real revenue',
            keyPoints: [
              { label: 'Grain', text: 'One row per order_id — unchanged from source' },
              { label: 'Filter', text: 'WHERE status = \'completed\' — excludes cancelled and pending' }
            ],
            sql: '...', columnMappings: [
          { inputs: ['order_id'], transform: null, output: 'order_id' },
          { inputs: ['customer_id'], transform: null, output: 'customer_id' },
          { inputs: ['amount'], transform: null, output: 'amount' },
        ], risks: [...] } },
        { data: { id: 'agg_by_cust', label: 'agg_by_cust', type: 'aggregate_cte',
            what: 'Aggregates completed orders to one row per customer with lifetime spend',
            why: 'Produces the customer-level spend metric used for tier classification and churn scoring',
            keyPoints: [
              { label: 'Grain', text: 'One row per customer_id' },
              { label: 'Join', text: 'INNER customers — enriches with name; unmatched orders are dropped' },
              { label: 'Aggregation', text: 'SUM(amount) as total_spend — lifetime value across all completed orders' }
            ],
            sql: '...', columnMappings: [
          { inputs: ['customer_id'], transform: null, output: 'customer_id' },
          { inputs: ['amount'], transform: 'SUM(amount)', output: 'total_spend',
            reason: 'Lifetime spend across completed orders, used for tier classification' },
          { inputs: ['first_name', 'last_name'], transform: 'CONCAT(first_name, \' \', last_name)', output: 'full_name',
            reason: 'Display name for customer-facing reports — legal name format' },
          { inputs: [], transform: 'CURRENT_DATE()', output: 'run_date',
            reason: 'Snapshot date stamped on each row for incremental load tracking' },
        ], risks: [...] } },

        // Final output
        { data: { id: 'final', label: 'Final Output', type: 'final_output',
            what: 'Selects the final customer spend report with all enriched columns',
            why: 'Terminal output returned to the caller or downstream consumer',
            keyPoints: [
              { label: 'Grain', text: 'One row per customer_id — same as agg_by_cust' }
            ],
            sql: '...', columnMappings: [...], risks: [...] } },

        // FROM subquery pseudo-node (aliased)
        { data: { id: 'category_spend', label: 'category_spend', alias: 'a', type: 'aggregate_cte',
            what: 'Aggregates order amounts by customer and product category',
            why: 'Spend breakdown by category feeds the customer preference model',
            keyPoints: [
              { label: 'Grain', text: 'One row per customer_id per category' },
              { label: 'Join', text: 'INNER orders × products — only orders with valid product references' },
              { label: 'Aggregation', text: 'SUM(amount) — total spend within each category' }
            ],
            sql: 'SELECT o.customer_id, p.category, SUM(o.amount) AS total\nFROM orders o JOIN products p ON o.product_id = p.id\nGROUP BY o.customer_id, p.category',
            columnMappings: [...], risks: [],
            isSubquery: true } },  // isSubquery flag for visual marker

        // FROM subquery pseudo-node (no alias, derived name)
        { data: { id: 'subq_orders_products', label: 'subq_orders_products', type: 'transform_cte',
            what: 'Joins orders with product details inline',
            why: 'Enriches order rows with product metadata for downstream grouping',
            keyPoints: [
              { label: 'Grain', text: 'One row per order line item' },
              { label: 'Join', text: 'INNER orders × products — drops orders with missing product_id' }
            ],
            sql: '...', columnMappings: [...],
            risks: ['Unnamed subquery with joins — consider extracting to a named CTE'],
            isSubquery: true } },

        // --- DML / PROCEDURE NODES ---

        // Target table — written by INSERT...SELECT (DML terminal node)
        { data: { id: 'analytics_customer_summary', label: 'analytics.customer_summary', type: 'target_table',
            operation: 'INSERT',
            what: 'Appends daily customer spend snapshot into the analytics summary table',
            why: 'Materializes the daily spend roll-up; downstream dashboards and the BI layer read from this table',
            keyPoints: [
              { label: 'Grain', text: 'One row per customer_id per snapshot_date' },
              { label: 'Note', text: 'Append-only INSERT — no dedup or upsert logic present' }
            ],
            sql: null,  // target_table nodes use buildRelationPreview() instead of raw SQL
            columnsOut: ['customer_id', 'total_spend', 'snapshot_date'],
            risks: ['No idempotency guard — INSERT without MERGE/upsert means re-runs create duplicates'] } },

        // Target table — written by MERGE (shows operation type)
        { data: { id: 'dim_customers', label: 'warehouse.dim_customers', type: 'target_table',
            operation: 'MERGE',
            what: 'Upserts customer dimension: inserts new, updates changed, soft-deletes removed',
            why: 'Maintains the slowly-changing dimension (SCD Type 1) for customer attributes used by all downstream analytics',
            keyPoints: [
              { label: 'Grain', text: 'One row per customer_id' },
              { label: 'Note', text: 'Three MERGE branches: update changed, insert new, soft-delete removed' }
            ],
            sql: null,
            columnsOut: ['customer_id', 'first_name', 'last_name', 'email', 'is_active', 'updated_at'],
            mergeBranches: [
              { condition: 'MATCHED AND source.updated_at > target.updated_at', action: 'UPDATE SET first_name, last_name, email, updated_at' },
              { condition: 'NOT MATCHED BY TARGET', action: 'INSERT (customer_id, first_name, last_name, email, is_active, updated_at)' },
              { condition: 'NOT MATCHED BY SOURCE', action: 'UPDATE SET is_active = FALSE' }
            ],
            risks: [] } },

        // Target table — CREATE TABLE AS (DDL terminal node)
        { data: { id: 'paid_customer_summary', label: 'paid_customer_summary', type: 'target_table',
            operation: 'CREATE TABLE',
            what: 'Materializes paid customer spend as a new persistent table',
            why: 'Creates a queryable table from the CTE pipeline for downstream joins and dashboards',
            keyPoints: [
              { label: 'Grain', text: 'One row per customer_id' },
              { label: 'Filter', text: 'WHERE status = \'paid\' — only paid orders contribute to spend' }
            ],
            sql: null,
            columnsOut: ['customer_id', 'total_spend', 'order_count'],
            risks: ['Destructive write — CREATE TABLE fails if table already exists; use CREATE OR REPLACE for idempotency'] } },

        // Guard query source — referenced by IF EXISTS in a procedure
        { data: { id: 'staging_raw_orders', label: 'staging.raw_orders', type: 'source_table',
            what: 'Staging table checked by guard query before INSERT',
            why: 'Raw orders landed by the ingestion pipeline; guard checks for today\'s load before proceeding',
            keyPoints: [],
            sql: null,
            columnsOut: ['order_id', 'customer_id', 'amount', 'load_date'],
            risks: [] } },
      ].map((node) => ({
        ...node,
        data: {
          ...node.data,
          displayLabel: getDisplayNodeName(node.data),
        },
      })),
      edges: [
        // Normal solid edges — standard data flow
        { data: { source: 'orders', target: 'raw_orders' } },
        { data: { source: 'raw_orders', target: 'agg_by_cust' } },
        { data: { source: 'customers', target: 'agg_by_cust' } },
        { data: { source: 'agg_by_cust', target: 'final' } },

        // FROM subquery: one edge per source table → pseudo-node, then pseudo-node → parent
        { data: { source: 'orders',   target: 'category_spend' } },
        { data: { source: 'products', target: 'category_spend' } },
        { data: { source: 'category_spend', target: 'final' } },

        // Scalar correlated subquery in SELECT — dashed, warning color, labeled with output column
        { data: { source: 'events', target: 'agg_by_cust', type: 'correlated', label: 'last_event_date' } },

        // WHERE IN / EXISTS — dashed, muted color, labeled with filter role
        { data: { source: 'vip_list', target: 'raw_orders', type: 'filter_dep', label: 'IN filter' } },

        // --- DML / PROCEDURE EDGES ---

        // Data flow into DML target — solid edge, same as any other data dependency
        { data: { source: 'agg_by_cust', target: 'analytics_customer_summary' } },

        // MERGE: source flows into target
        { data: { source: 'staging_raw_orders', target: 'dim_customers' } },

        // Control dependency — dashed terracotta, guard query controls whether write executes
        // Used for IF EXISTS, WHILE EXISTS, or branch predicates in procedures
        { data: { source: 'staging_raw_orders', target: 'analytics_customer_summary', type: 'control_dep', label: 'IF EXISTS guard' } },
      ]
    },

    style: [
      // --- BASE NODE STYLE ---
      {
        selector: 'node',
        style: {
          'label': 'data(displayLabel)',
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
      {
        selector: 'node[type="target_table"]',
        style: { 'background-color': '#B85C4B' }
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

      // --- EDGES (default: solid, normal data flow) ---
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

      // --- CORRELATED SUBQUERY edge (scalar subquery in SELECT) ---
      // Dashed, warning yellow — signals per-row execution cost
      {
        selector: 'edge[type="correlated"]',
        style: {
          'line-style': 'dashed',
          'line-dash-pattern': [6, 3],
          'line-color': '#D4A843',
          'target-arrow-color': '#D4A843',
          'target-arrow-shape': 'triangle',
          'curve-style': 'bezier',
          'arrow-scale': 1.0,
          'opacity': 0.85,
          'label': 'data(label)',
          'font-size': '10px',
          'color': '#D4A843',
          'text-background-opacity': 1,
          'text-background-color': '#FAF7F2',
          'text-background-padding': '2px',
          'text-border-opacity': 0,
        }
      },

      // --- FILTER DEPENDENCY edge (WHERE IN / EXISTS subquery) ---
      // Dashed, muted — a filter dependency, not a row-producing flow
      {
        selector: 'edge[type="filter_dep"]',
        style: {
          'line-style': 'dashed',
          'line-dash-pattern': [4, 4],
          'line-color': '#9E9790',
          'target-arrow-color': '#9E9790',
          'target-arrow-shape': 'triangle',
          'curve-style': 'bezier',
          'arrow-scale': 1.0,
          'opacity': 0.6,
          'label': 'data(label)',
          'font-size': '10px',
          'color': '#9E9790',
          'text-background-opacity': 1,
          'text-background-color': '#FAF7F2',
          'text-background-padding': '2px',
        }
      },

      // --- CONTROL DEPENDENCY edge (IF EXISTS / guarded write) ---
      // Dashed terracotta — execution guard, not row-producing flow
      {
        selector: 'edge[type="control_dep"]',
        style: {
          'line-style': 'dashed',
          'line-dash-pattern': [2, 6],
          'line-color': '#B85C4B',
          'target-arrow-color': '#B85C4B',
          'target-arrow-shape': 'triangle',
          'curve-style': 'bezier',
          'arrow-scale': 1.0,
          'opacity': 0.7,
          'label': 'data(label)',
          'font-size': '10px',
          'color': '#B85C4B',
          'text-background-opacity': 1,
          'text-background-color': '#FAF7F2',
          'text-background-padding': '2px',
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

## Dual-Lane DAG (Data / Ops)

When the analyzer tags nodes with `lane: 'data'` or `lane: 'ops'`, the graph supports two rendering modes. **Data-only** (default) shows only the main business pipeline. **Expanded** reveals both lanes as independently laid-out bands with cross-lane edges connecting them.

### State & Initialization

```javascript
// --- Lane state ---
let opsMode = 'data-only';   // 'data-only' | 'expanded'
let currentRankDir = 'LR';

// Detect ops nodes from analysis JSON
const opsNodeCount = analysisData.nodes.filter(n => n.lane === 'ops').length;
const hasOps = opsNodeCount > 0;

// Conditionally add the ops background element to the Cytoscape elements array
if (hasOps) {
  elements.nodes.push({
    data: {
      id: 'ops-band-bg',
      label: 'Ops / Run Control',
      type: 'ops_band_bg',
      lane: 'ops',
    }
  });
}

// After cy.ready():
if (hasOps) {
  document.getElementById('ops-toggle').style.display = '';
  document.getElementById('ops-toggle-count').textContent = opsNodeCount;
}
applyLaneLayout();
```

### Show Ops Toggle

Only rendered when ops nodes exist. Placed inside `.layout-controls` alongside the LR / TB / Fit buttons.

**HTML:**
```html
<button class="layout-btn ops-toggle" id="ops-toggle" onclick="toggleOps()" title="Toggle operational nodes" style="display:none">
  <span class="ops-toggle-icon">⚙</span> Ops <span class="ops-toggle-count" id="ops-toggle-count">0</span>
</button>
```

**CSS:**
```css
.ops-toggle {
  width: auto;
  padding: 0 10px;
  gap: 4px;
  font-family: var(--font-mono);
  font-size: var(--text-xs);
  text-transform: uppercase;
  letter-spacing: 0.05em;
}
.ops-toggle.active {
  background: var(--color-accent);
  color: #fff;
  border-color: var(--color-accent);
}
.ops-toggle-icon { font-style: normal; }
.ops-toggle-count {
  display: inline-block;
  padding: 0 5px;
  border-radius: var(--radius-full);
  background: rgba(0, 0, 0, 0.1);
  font-size: 10px;
}
.ops-toggle.active .ops-toggle-count {
  background: rgba(255, 255, 255, 0.25);
}
```

**JS:**
```javascript
function toggleOps() {
  opsMode = opsMode === 'data-only' ? 'expanded' : 'data-only';

  const btn = document.getElementById('ops-toggle');
  btn.classList.toggle('active', opsMode === 'expanded');

  applyLaneLayout();
  updateOpsIndicator();
}
```

### Layout Dispatch

Central routing function — every layout trigger (initial load, LR/TB switch, ops toggle) calls this.

```javascript
function applyLaneLayout() {
  if (!hasOps || opsMode === 'data-only') {
    layoutDataOnly();
  } else {
    layoutExpanded();
  }
}
```

### Mode: Data-Only (Default)

Hides ops nodes and any edge touching an ops node, then runs standard cytoscape-dagre on visible data elements.

```javascript
function layoutDataOnly() {
  // Hide ops nodes (including background)
  cy.nodes('[lane="ops"]').hide();

  // Hide cross-lane edges; show data-internal edges
  cy.edges().forEach(function(e) {
    var sLane = e.source().data('lane');
    var tLane = e.target().data('lane');
    (sLane === 'ops' || tLane === 'ops') ? e.hide() : e.show();
  });

  // Ensure data nodes are visible
  cy.nodes('[lane="data"]').show();

  // Standard cytoscape-dagre layout on visible elements
  cy.layout({
    name: 'dagre',
    rankDir: currentRankDir,
    nodeSep: 60,
    rankSep: 100,
    padding: 40,
    animate: true,
    animationDuration: 300,
  }).run();
}
```

### Mode: Expanded (Two-Band Layout)

Shows all elements, runs dagre.js **directly** (not cytoscape-dagre) for two independent passes, then shifts the ops band below the data band (LR) or to the right (TB). Cross-lane edges stay in Cytoscape for rendering but are excluded from both dagre passes.

```javascript
function layoutExpanded() {
  var BAND_GAP = 80;   // px between data and ops bands
  var BAND_PAD = 30;   // px padding inside ops background

  // Show all elements so dimensions are available
  cy.elements().show();

  var dataNodes = cy.nodes('[lane="data"]');
  var opsNodes  = cy.nodes('[lane="ops"]').not('#ops-band-bg');

  if (opsNodes.empty()) return layoutDataOnly();

  // --- Data band: dagre pass ---
  var dg = new dagre.graphlib.Graph();
  dg.setGraph({ rankdir: currentRankDir, nodesep: 60, ranksep: 100 });
  dg.setDefaultEdgeLabel(function() { return {}; });

  dataNodes.forEach(function(n) {
    dg.setNode(n.id(), { width: n.outerWidth(), height: n.outerHeight() });
  });
  cy.edges().forEach(function(e) {
    if (e.source().data('lane') === 'data' && e.target().data('lane') === 'data') {
      dg.setEdge(e.source().id(), e.target().id());
    }
  });
  dagre.layout(dg);

  // --- Ops band: dagre pass ---
  var og = new dagre.graphlib.Graph();
  og.setGraph({ rankdir: currentRankDir, nodesep: 60, ranksep: 100 });
  og.setDefaultEdgeLabel(function() { return {}; });

  opsNodes.forEach(function(n) {
    og.setNode(n.id(), { width: n.outerWidth(), height: n.outerHeight() });
  });
  cy.edges().forEach(function(e) {
    if (e.source().data('lane') === 'ops' && e.target().data('lane') === 'ops') {
      og.setEdge(e.source().id(), e.target().id());
    }
  });
  dagre.layout(og);

  // --- Compute offset to stack ops below data (LR) or right of data (TB) ---
  var dataMax = -Infinity, opsMin = Infinity;

  if (currentRankDir === 'LR') {
    // Stack vertically: find data bottom, ops top
    dg.nodes().forEach(function(id) {
      var n = dg.node(id);
      dataMax = Math.max(dataMax, n.y + n.height / 2);
    });
    og.nodes().forEach(function(id) {
      var n = og.node(id);
      opsMin = Math.min(opsMin, n.y - n.height / 2);
    });
  } else {
    // Stack horizontally: find data right, ops left
    dg.nodes().forEach(function(id) {
      var n = dg.node(id);
      dataMax = Math.max(dataMax, n.x + n.width / 2);
    });
    og.nodes().forEach(function(id) {
      var n = og.node(id);
      opsMin = Math.min(opsMin, n.x - n.width / 2);
    });
  }

  var shift   = dataMax + BAND_GAP - opsMin;
  var offsetX = currentRankDir === 'LR' ? 0 : shift;
  var offsetY = currentRankDir === 'LR' ? shift : 0;

  // --- Apply positions with animation ---
  dataNodes.forEach(function(n) {
    var pos = dg.node(n.id());
    n.animate({ position: { x: pos.x, y: pos.y } }, { duration: 300 });
  });

  opsNodes.forEach(function(n) {
    var pos = og.node(n.id());
    n.animate(
      { position: { x: pos.x + offsetX, y: pos.y + offsetY } },
      { duration: 300 }
    );
  });

  // --- Position ops background node from computed targets ---
  var bgMinX = Infinity, bgMaxX = -Infinity;
  var bgMinY = Infinity, bgMaxY = -Infinity;

  opsNodes.forEach(function(n) {
    var pos = og.node(n.id());
    var tx  = pos.x + offsetX;
    var ty  = pos.y + offsetY;
    bgMinX = Math.min(bgMinX, tx - pos.width  / 2);
    bgMaxX = Math.max(bgMaxX, tx + pos.width  / 2);
    bgMinY = Math.min(bgMinY, ty - pos.height / 2);
    bgMaxY = Math.max(bgMaxY, ty + pos.height / 2);
  });

  var bgNode = cy.getElementById('ops-band-bg');
  bgNode.position({
    x: (bgMinX + bgMaxX) / 2,
    y: (bgMinY + bgMaxY) / 2,
  });
  bgNode.style({
    'width':  (bgMaxX - bgMinX) + 2 * BAND_PAD,
    'height': (bgMaxY - bgMinY) + 2 * BAND_PAD,
  });
  bgNode.show();

  // Fit after node animations complete
  setTimeout(function() { cy.fit(40); }, 320);
}
```

### Ops Band Background Node

A non-interactive Cytoscape node drawn behind the ops band. Added to elements only when `lane: 'ops'` nodes exist (see Initialization above).

**Cytoscape style:**
```javascript
{
  selector: '#ops-band-bg',
  style: {
    'background-color': 'var(--color-ops-band-bg)',   // rgba(155, 135, 110, 0.06)
    'border-width': 1,
    'border-color': 'var(--color-ops-band-border)',    // #E5DFD6
    'border-style': 'dashed',
    'shape': 'roundrectangle',
    'label': 'Ops / Run Control',
    'text-valign': 'top',
    'text-halign': 'center',
    'text-margin-y': -6,
    'font-size': '11px',
    'color': '#9E9790',
    'font-family': '"DM Sans", sans-serif',
    'font-weight': 600,
    'text-transform': 'uppercase',
    'letter-spacing': '0.05em',
    'z-index': 0,
    'events': 'no',
    'overlay-opacity': 0,
    'text-outline-width': 0,
  }
}
```

**Note:** Cytoscape uses string values for CSS custom properties in its style blocks. Use the token names from `design-system.md` as comments but resolve to concrete values in the generated HTML if Cytoscape does not support `var()`.

### Cross-Lane Edges

Edges connecting a `data` node to an `ops` node (or vice versa) — typically `type: 'control_dep'`:

- **Data-only mode:** hidden alongside their ops endpoint (the `layoutDataOnly` hide loop covers this)
- **Expanded mode:** visible — rendered as bezier curves between bands
- **Both dagre passes:** excluded — they don't influence the ranking of either band (the edge-classification `if` guards in `layoutExpanded` handle this)

No additional styling needed — cross-lane edges inherit the `control_dep` dashed terracotta style from the base Cytoscape stylesheet.

### Node Click Handler Update

Guard the click handler so the background node never opens the side panel:

```javascript
cy.on('tap', 'node', function(evt) {
  var node = evt.target;
  if (node.id() === 'ops-band-bg') return;   // non-interactive background
  openSidePanel(node.data());
  // ... highlight connected edges (unchanged)
});
```

### Integration with Layout Controls

Update `setLayout()` to route through `applyLaneLayout()` so LR/TB switches respect the current ops mode:

```javascript
function setLayout(direction) {
  currentRankDir = direction;
  document.querySelectorAll('.layout-btn:not(.ops-toggle)').forEach(function(b) {
    b.classList.remove('active');
  });
  event.target.classList.add('active');
  applyLaneLayout();    // replaces direct cy.layout() call
}

function fitGraph() {
  window._cy.fit(40);
}
```

### Summary Header Ops Indicator

Shows the current lane mode in the header stats area. Only rendered when ops nodes exist.

**HTML** (appended to `.summary-right`):
```html
<span class="summary-stat ops-indicator" id="ops-indicator" style="display:none">
  <span class="ops-indicator-dot"></span>
  <span id="ops-indicator-text">main path only</span>
</span>
```

**CSS:**
```css
.ops-indicator {
  display: flex;
  align-items: center;
  gap: 6px;
}
.ops-indicator-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--color-accent);
}
.ops-indicator.expanded .ops-indicator-dot {
  background: var(--color-warning);
}
```

**JS:**
```javascript
// Call once at init if hasOps, and on every toggleOps()
function updateOpsIndicator() {
  var el   = document.getElementById('ops-indicator');
  var text = document.getElementById('ops-indicator-text');
  if (!el) return;
  el.style.display = '';
  if (opsMode === 'expanded') {
    el.classList.add('expanded');
    text.textContent = 'ops expanded';
  } else {
    el.classList.remove('expanded');
    text.textContent = 'main path only';
  }
}
```

---

## Side Panel (Tabbed)

The detail panel that slides in from the right when a node is clicked. Uses a 3-tab layout so each section gets its own dedicated vertical space — no more scrolling past long SQL to find column mappings.

**Tabs:**
1. **Overview & SQL** — What/Why, key points, operation badge (target nodes), MERGE branches (MERGE nodes), full syntax-highlighted SQL
2. **Columns (N)** — searchable column lineage table; N = output column count
3. **Risks (N)** — shown only when risk flags exist; N = risk count

If `nodeData.isSubquery` is `true`, the side-panel type badge must say `Source/Filter/Transform/Aggregate Subquery`, never `... CTE`.

**HTML:**
```html
<aside class="side-panel" id="side-panel">
  <div class="panel-resizer" id="panel-resizer"></div>
  <div class="side-panel-content">
    <button class="panel-close" onclick="closeSidePanel()" aria-label="Close panel">&times;</button>

    <div class="panel-header">
      <span class="node-type-badge" id="panel-type-badge">source_table</span>
      <h2 class="panel-node-name" id="panel-node-name">orders</h2>
      <p class="panel-alias" id="panel-alias" style="display:none"></p>
      <p class="panel-purpose" id="panel-purpose">Raw orders table from production database</p>
    </div>

    <!-- Tab navigation -->
    <div class="panel-tabs">
      <button class="panel-tab active" data-tab="overview" onclick="switchTab('overview')">Overview & SQL</button>
      <button class="panel-tab" data-tab="lineage" id="tab-btn-lineage" onclick="switchTab('lineage')">
        Columns <span class="tab-count" id="tab-count-lineage"></span>
      </button>
      <button class="panel-tab" data-tab="risks" id="tab-btn-risks" onclick="switchTab('risks')" style="display:none">
        Risks <span class="tab-count tab-count-warning" id="tab-count-risks"></span>
      </button>
    </div>

    <!-- Tab: Overview & SQL -->
    <div class="tab-content active" id="tab-content-overview">
      <!-- What — one sentence: what this node does to the data -->
      <div class="panel-section">
        <h3 class="panel-section-title">What</h3>
        <p class="panel-what" id="panel-what"></p>
      </div>
      <!-- Why — one sentence: business meaning / why this exists -->
      <div class="panel-section">
        <h3 class="panel-section-title">Why</h3>
        <p class="panel-why" id="panel-why"></p>
      </div>
      <!-- Key Points — structured data decisions (Grain, Filter, Join, etc.) -->
      <div class="panel-section" id="panel-keypoints-section" style="display:none">
        <h3 class="panel-section-title">Key Points</h3>
        <div id="panel-keypoints"></div>
      </div>
      <!-- Operation badge — shown only for target_table nodes -->
      <div class="panel-section" id="panel-operation-section" style="display:none">
        <span class="operation-badge" id="panel-operation-badge"></span>
      </div>
      <!-- MERGE branches — shown only for MERGE target nodes with mergeBranches data -->
      <div class="panel-section" id="panel-merge-section" style="display:none">
        <h3 class="panel-section-title">MERGE Branches</h3>
        <div id="panel-merge-branches"></div>
      </div>
      <div class="panel-section">
        <h3 class="panel-section-title">SQL</h3>
        <pre class="sql-block"><code id="panel-sql"></code></pre>
      </div>
    </div>

    <!-- Tab: Column Lineage -->
    <div class="tab-content" id="tab-content-lineage">
      <div class="col-search-bar">
        <input type="text" id="col-search" placeholder="Search columns…" oninput="filterColumnTable(this.value)">
      </div>
      <div id="panel-col-mapper"></div>
    </div>

    <!-- Tab: Risks -->
    <div class="tab-content" id="tab-content-risks">
      <div class="risk-flags" id="panel-risks"></div>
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
  margin-bottom: var(--space-5);
  padding-bottom: var(--space-5);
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
.panel-alias {
  margin: 0 0 var(--space-2) 0;
  font-family: var(--font-mono);
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}

/* Tab navigation */
.panel-tabs {
  display: flex;
  gap: 0;
  border-bottom: 2px solid var(--color-border);
  margin-bottom: var(--space-5);
}
.panel-tab {
  padding: var(--space-2) var(--space-4);
  background: none;
  border: none;
  border-bottom: 2px solid transparent;
  margin-bottom: -2px;
  font-family: var(--font-body);
  font-size: var(--text-sm);
  font-weight: 500;
  color: var(--color-text-muted);
  cursor: pointer;
  transition: color var(--duration-fast), border-color var(--duration-fast);
  white-space: nowrap;
}
.panel-tab:hover { color: var(--color-text); }
.panel-tab.active {
  color: var(--color-accent);
  border-bottom-color: var(--color-accent);
  font-weight: 600;
}
.tab-count {
  display: inline-block;
  margin-left: 4px;
  padding: 0 6px;
  border-radius: var(--radius-full);
  background: var(--color-border-light);
  font-size: var(--text-xs);
  font-family: var(--font-mono);
  color: var(--color-text-secondary);
  vertical-align: middle;
}
.tab-count-warning {
  background: var(--color-warning-light);
  color: var(--color-warning);
}

/* Tab content */
.tab-content { display: none; }
.tab-content.active { display: block; }

/* Sections inside tabs */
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
.panel-what, .panel-why {
  font-size: var(--text-base);
  color: var(--color-text);
  margin: 0;
  padding: var(--space-3) var(--space-4);
  background: var(--color-surface);
  border-radius: var(--radius-sm);
}
.panel-why {
  font-style: italic;
  background: var(--color-accent-light);
  border-left: 3px solid var(--color-accent);
}

/* Key points — structured label + text pairs */
.key-point {
  display: flex;
  gap: var(--space-3);
  align-items: baseline;
  margin-bottom: var(--space-2);
  padding: var(--space-2) var(--space-3);
  border-radius: var(--radius-sm);
  background: var(--color-surface);
}
.key-point-label {
  display: inline-block;
  min-width: 80px;
  padding: var(--space-1) var(--space-2);
  border-radius: var(--radius-sm);
  font-family: var(--font-mono);
  font-size: var(--text-xs);
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  text-align: center;
  color: #fff;
  flex-shrink: 0;
}
.key-point-text {
  font-size: var(--text-sm);
  color: var(--color-text);
  line-height: 1.4;
}
/* Label colors — each label category gets a distinct tint */
.kp-grain       { background: var(--node-aggregate); }
.kp-filter      { background: var(--node-filter); }
.kp-join        { background: var(--node-transform); }
.kp-aggregation { background: var(--node-aggregate); }
.kp-derived     { background: #8B6DB0; }
.kp-sort        { background: var(--node-source); }
.kp-note        { background: var(--color-text-muted); }
```

**JS — open/close/tab switching:**
```javascript
function buildSourceRelationPreview(nodeData) {
  const cols = nodeData.columnsOut || [];
  const lines = [`-- source table: ${nodeData.label}`];

  if (cols.length === 0) {
    lines.push('-- columns: unknown');
  } else {
    lines.push('-- columns:');
    cols.forEach(col => lines.push(`--   ${col}`));
  }

  return lines.join('\n');
}

function getDisplayNodeName(nodeData) {
  return nodeData.label;
}

function getDisplayNodeType(nodeData) {
  const prettyType = {
    source_table: 'Source Table',
    filter_cte: 'Filter CTE',
    transform_cte: 'Transform CTE',
    aggregate_cte: 'Aggregate CTE',
    final_output: 'Final Output',
    target_table: 'Target Table',
  };
  const baseType = prettyType[nodeData.type] || nodeData.type.replace(/_/g, ' ');
  if (!nodeData.isSubquery) return baseType;
  return baseType.replace(/\bCTE\b/i, 'Subquery');
}

function getHoverNodeType(nodeData) {
  return getDisplayNodeType(nodeData);
}

function openSidePanel(nodeData) {
  const panel     = document.getElementById('side-panel');
  const container = document.getElementById('graph-container');

  // Type badge
  const badge = document.getElementById('panel-type-badge');
  badge.textContent = getDisplayNodeType(nodeData);
  badge.className = 'node-type-badge badge-' + nodeData.type;

  // Header
  document.getElementById('panel-node-name').textContent = getDisplayNodeName(nodeData);
  const aliasEl = document.getElementById('panel-alias');
  if (nodeData.alias && nodeData.alias !== nodeData.label) {
    aliasEl.textContent = `Alias: ${nodeData.alias}`;
    aliasEl.style.display = '';
  } else {
    aliasEl.style.display = 'none';
  }
  document.getElementById('panel-purpose').textContent   = nodeData.what;

  // What & Why
  document.getElementById('panel-what').textContent  = nodeData.what;
  document.getElementById('panel-why').textContent   = nodeData.why;

  // Key Points
  const kpSection = document.getElementById('panel-keypoints-section');
  const kpContainer = document.getElementById('panel-keypoints');
  const keyPoints = nodeData.keyPoints || [];
  if (keyPoints.length > 0) {
    kpContainer.innerHTML = keyPoints.map(function(kp) {
      var labelClass = 'kp-' + kp.label.toLowerCase();
      return '<div class="key-point">' +
        '<span class="key-point-label ' + labelClass + '">' + kp.label + '</span>' +
        '<span class="key-point-text">' + kp.text + '</span>' +
      '</div>';
    }).join('');
    kpSection.style.display = '';
  } else {
    kpSection.style.display = 'none';
  }

  // Operation badge — shown only for target_table nodes
  const opSection = document.getElementById('panel-operation-section');
  const opBadge   = document.getElementById('panel-operation-badge');
  if (nodeData.type === 'target_table' && nodeData.operation) {
    opBadge.textContent = nodeData.operation;
    opSection.style.display = '';
  } else {
    opSection.style.display = 'none';
  }

  // MERGE branches — shown only when mergeBranches data exists
  const mergeSection = document.getElementById('panel-merge-section');
  const mergeBranches = document.getElementById('panel-merge-branches');
  if (nodeData.mergeBranches && nodeData.mergeBranches.length) {
    mergeBranches.innerHTML = nodeData.mergeBranches.map(function(b) {
      return '<div class="merge-branch">' +
        '<div class="merge-branch-condition">' + b.condition + '</div>' +
        '<div class="merge-branch-action">→ ' + b.action + '</div>' +
      '</div>';
    }).join('');
    mergeSection.style.display = '';
  } else {
    mergeSection.style.display = 'none';
  }

  // SQL
  document.getElementById('panel-sql').innerHTML =
    highlightSQL(
      nodeData.type === 'source_table'
        ? buildSourceRelationPreview(nodeData)
        : (nodeData.sql || '-- no SQL')
    );

  // Column lineage
  const mapperContainer = document.getElementById('panel-col-mapper');
  document.getElementById('col-search').value = '';
  if (
    nodeData.type === 'source_table' ||
    (nodeData.type === 'target_table' && !(nodeData.columnMappings || []).length)
  ) {
    const cols = nodeData.columnsOut || [];
    document.getElementById('tab-count-lineage').textContent = cols.length;
    mapperContainer.innerHTML = `<div class="col-source-list">${
      cols.map(c => `<span class="col-chip col-chip-out">${c}</span>`).join('')
    }</div>`;
  } else {
    const mappings = nodeData.columnMappings || [];
    document.getElementById('tab-count-lineage').textContent = mappings.length;
    renderColumnTable(mappings, mapperContainer);
  }

  // Risks tab — show only when risks exist
  const riskBtn       = document.getElementById('tab-btn-risks');
  const risksContainer = document.getElementById('panel-risks');
  if (nodeData.risks && nodeData.risks.length > 0) {
    riskBtn.style.display = '';
    document.getElementById('tab-count-risks').textContent = nodeData.risks.length;
    risksContainer.innerHTML = nodeData.risks.map(r =>
      `<div class="risk-badge"><span class="risk-icon">⚠</span> ${r}</div>`
    ).join('');
  } else {
    riskBtn.style.display = 'none';
  }

  // Always open on Overview tab
  switchTab('overview');

  // Show panel; keep graph container right-edge in sync with current panel width
  panel.classList.add('open');
  container.classList.add('panel-open');
  const w = parseInt(panel.style.width) || 420;
  container.style.right = w + 'px';
}

function closeSidePanel() {
  const panel     = document.getElementById('side-panel');
  const container = document.getElementById('graph-container');
  panel.classList.remove('open');
  container.classList.remove('panel-open');
  container.style.right = '';
}

function switchTab(tabName) {
  document.querySelectorAll('.panel-tab').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
  document.querySelector(`.panel-tab[data-tab="${tabName}"]`).classList.add('active');
  document.getElementById('tab-content-' + tabName).classList.add('active');
}
```

---

## Resizable Side Panel

Drag handle anchored to the left border of the side panel. Lets users stretch the panel from its default 420px up to 80% of the viewport — essential when reviewing long SQL or nodes with many columns.

**HTML** (already included in the Side Panel markup above — the `<div class="panel-resizer">` is the first child of `<aside class="side-panel">`):
```html
<div class="panel-resizer" id="panel-resizer"></div>
```

**CSS:**
```css
.panel-resizer {
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  width: 8px;
  cursor: col-resize;
  background: transparent;
  z-index: 10;
  transition: background var(--duration-fast);
}
.panel-resizer:hover,
.panel-resizer.dragging {
  background: var(--color-accent-muted);
  opacity: 0.35;
}
```

**JS:**
```javascript
(function() {
  const resizer = document.getElementById('panel-resizer');
  const panel   = document.getElementById('side-panel');
  const graph   = document.getElementById('graph-container');
  let   active  = false;

  resizer.addEventListener('mousedown', (e) => {
    active = true;
    resizer.classList.add('dragging');
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup',   onUp);
    e.preventDefault();
  });

  function onMove(e) {
    if (!active) return;
    const w = Math.max(320, Math.min(window.innerWidth * 0.8, window.innerWidth - e.clientX));
    panel.style.width = w + 'px';
    if (panel.classList.contains('open')) graph.style.right = w + 'px';
  }

  function onUp() {
    active = false;
    resizer.classList.remove('dragging');
    document.removeEventListener('mousemove', onMove);
    document.removeEventListener('mouseup',   onUp);
  }
})();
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
  <div class="legend-item">
    <span class="legend-dot" style="background: var(--node-target)"></span>
    Target Table
  </div>
  <!-- Edge type legend entries -->
  <div class="legend-item">
    <span class="legend-edge-dashed" style="border-color: #D4A843"></span>
    Correlated Subquery
  </div>
  <div class="legend-item">
    <span class="legend-edge-dashed" style="border-color: #9E9790"></span>
    Filter Dependency
  </div>
  <div class="legend-item">
    <span class="legend-edge-dashed" style="border-color: #B85C4B"></span>
    Control Dependency
  </div>
</div>
```

**CSS — add edge legend entries:**
```css
.legend-edge-dashed {
  display: inline-block;
  width: 20px;
  height: 0;
  border-top: 2px dashed currentColor;
  vertical-align: middle;
}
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

## Searchable Column Lineage Table

Replaces the old bipartite flow diagram. An interactive table scales to any number of columns and lets users search by column name, source, or transformation — essential when a CTE has 20+ columns.

**Data shape** (per node):
```javascript
// For CTEs:
columnMappings: [
  // pass-through — transform is null, no reason needed
  { inputs: ['customer_id'], transform: null, output: 'customer_id' },

  // transform = FULL SQL expression (not just the function name)
  { inputs: ['amount'], transform: 'SUM(fo.amount)', output: 'total_spend',
    reason: 'Lifetime spend across all completed orders, used for tier classification' },

  // many-to-one: full expression reveals separator/dialect
  { inputs: ['first_name', 'last_name'],
    transform: "first_name || ' ' || last_name",
    output: 'full_name',
    reason: 'Display name for customer-facing reports — legal name format' },

  // computed (no source): full expression
  { inputs: [], transform: 'CURRENT_DATE()', output: 'run_date',
    reason: 'Snapshot date stamped on each row for incremental load tracking' },

  // type cast: full expression; reason only if non-obvious
  { inputs: ['created_at'], transform: 'created_at::DATE', output: 'created_date' },

  // CASE: full expression shows actual thresholds
  { inputs: ['total_spend'],
    transform: "CASE\n  WHEN total_spend >= 1000 THEN 'platinum'\n  WHEN total_spend >= 500  THEN 'gold'\n  ELSE 'bronze'\nEND",
    output: 'customer_tier',
    reason: 'Loyalty tier driven by 3-month rolling spend' },
]
// transform: the exact SQL expression that produces the output column — null for plain pass-throughs.
// reason: business context — skip for trivial casts and obvious pass-throughs.

// For source tables (flat chip list, no table):
columnsOut: ['order_id', 'customer_id', 'amount', 'status']
```

**HTML** (inside the Column Lineage tab — already in the Side Panel markup):
```html
<div class="col-search-bar">
  <input type="text" id="col-search" placeholder="Search columns…" oninput="filterColumnTable(this.value)">
</div>
<div id="panel-col-mapper"></div>
```

**CSS:**
```css
/* Search bar */
.col-search-bar {
  margin-bottom: var(--space-4);
}
.col-search-bar input {
  width: 100%;
  padding: var(--space-2) var(--space-3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  font-family: var(--font-mono);
  font-size: var(--text-sm);
  background: var(--color-surface);
  color: var(--color-text);
  box-sizing: border-box;
  transition: border-color var(--duration-fast);
}
.col-search-bar input:focus {
  outline: none;
  border-color: var(--color-accent-muted);
}
.col-search-bar input::placeholder {
  color: var(--color-text-muted);
}

/* Table */
.col-lineage-table {
  width: 100%;
  border-collapse: collapse;
  font-size: var(--text-sm);
}
.col-lineage-table th {
  text-align: left;
  font-family: var(--font-display);
  font-size: var(--text-xs);
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--color-text-muted);
  padding: var(--space-2) var(--space-3);
  border-bottom: 2px solid var(--color-border);
}
.col-lineage-table td {
  padding: var(--space-2) var(--space-3);
  vertical-align: top;
  border-bottom: 1px solid var(--color-border-light);
  line-height: var(--leading-normal);
}
.col-table-row:hover td {
  background: var(--color-accent-light);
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
  background: var(--color-accent-light);
}
.col-chip-computed {
  background: transparent;
  color: var(--color-text-muted);
  font-style: italic;
  border-style: dashed;
}

/* Source table: flat chip list */
.col-source-list {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  padding-top: var(--space-2);
}

/* SQL expression block inside the Logic & Meaning cell */
.col-expr-block {
  display: block;
  font-family: var(--font-mono);
  font-size: 11px;
  color: #A6E3A1;                      /* soft green — readable on dark bg */
  background: rgba(30, 30, 46, 0.82);  /* IDE-dark, same family as .sql-block */
  padding: 3px 8px;
  border-radius: 5px;
  white-space: pre-wrap;               /* preserves CASE / multi-line indentation */
  word-break: break-all;
  line-height: 1.6;
}
.col-reason {
  display: block;
  margin-top: 4px;
  font-size: var(--text-xs);
  font-style: italic;
  color: var(--color-text-secondary);
}
.col-passthrough {
  font-size: var(--text-xs);
  color: var(--color-text-muted);
  font-style: italic;
}
```

**JS — render + search:**
```javascript
function renderColumnTable(mappings, container) {
  if (!mappings || mappings.length === 0) {
    container.innerHTML = '<span style="color:var(--color-text-muted);font-style:italic;font-size:var(--text-sm)">No column mapping available</span>';
    return;
  }

  const rows = mappings.map(m => {
    const sources = m.inputs.length > 0
      ? m.inputs.map(i => `<span class="col-chip">${i}</span>`).join(' ')
      : `<span class="col-chip col-chip-computed">computed</span>`;

    const transformHtml = m.transform
      ? `<code class="col-expr-block">${m.transform.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')}</code>`
      : '';
    const reasonHtml = m.reason
      ? `<span class="col-reason">${m.reason}</span>`
      : (!m.transform ? `<span class="col-passthrough">pass-through</span>` : '');
    const logicHtml = [transformHtml, reasonHtml].filter(Boolean).join('');

    return `
      <tr class="col-table-row">
        <td><span class="col-chip col-chip-out">${m.output}</span></td>
        <td>${sources}</td>
        <td>${logicHtml}</td>
      </tr>`;
  }).join('');

  container.innerHTML = `
    <table class="col-lineage-table">
      <thead>
        <tr>
          <th>Output</th>
          <th>Source(s)</th>
          <th>Logic &amp; Meaning</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>`;
}

function filterColumnTable(query) {
  const q = query.toLowerCase();
  document.querySelectorAll('.col-table-row').forEach(row => {
    row.style.display = row.textContent.toLowerCase().includes(q) ? '' : 'none';
  });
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
  tooltip.textContent = node.data('displayLabel') + ' (' + getHoverNodeType(node.data()) + ')';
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
.badge-target_table    { background: var(--node-target); }

/* --- Operation badge for target_table nodes --- */
.operation-badge {
  display: inline-block;
  padding: var(--space-1) var(--space-3);
  border-radius: var(--radius-sm);
  font-family: var(--font-mono);
  font-size: var(--text-xs);
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--node-target);
  background: rgba(184, 92, 75, 0.1);
  border: 1px solid rgba(184, 92, 75, 0.3);
}

/* --- MERGE branch display --- */
.merge-branch {
  padding: var(--space-3);
  margin-bottom: var(--space-2);
  border-radius: var(--radius-sm);
  background: var(--color-surface);
  border-left: 3px solid var(--node-target);
}
.merge-branch-condition {
  font-family: var(--font-mono);
  font-size: var(--text-xs);
  font-weight: 600;
  color: var(--color-text);
  margin-bottom: var(--space-1);
}
.merge-branch-action {
  font-family: var(--font-mono);
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}
```
