(function () {
  "use strict";

  var analysisScript = document.getElementById("analysis-data");
  if (!analysisScript || typeof cytoscape === "undefined") {
    return;
  }

  if (typeof cytoscapeDagre !== "undefined") {
    cytoscape.use(cytoscapeDagre);
  }

  var analysisData = normalizeAnalysis(JSON.parse(analysisScript.textContent));
  var state = {
    currentRankDir: "LR",
    opsMode: "data-only",
    hasOps: analysisData.nodes.some(function (node) { return node.lane === "ops"; }),
  };

  var dom = {
    title: document.getElementById("summary-title"),
    summary: document.getElementById("summary-desc"),
    statNodes: document.getElementById("stat-nodes"),
    statEdges: document.getElementById("stat-edges"),
    statRisks: document.getElementById("stat-risks"),
    opsIndicator: document.getElementById("ops-indicator"),
    opsIndicatorText: document.getElementById("ops-indicator-text"),
    graphContainer: document.getElementById("graph-container"),
    cy: document.getElementById("cy"),
    sidePanel: document.getElementById("side-panel"),
    panelClose: document.getElementById("panel-close"),
    panelTypeBadge: document.getElementById("panel-type-badge"),
    panelNodeName: document.getElementById("panel-node-name"),
    panelAlias: document.getElementById("panel-alias"),
    panelPurpose: document.getElementById("panel-purpose"),
    panelWhat: document.getElementById("panel-what"),
    panelWhy: document.getElementById("panel-why"),
    panelKeypointsSection: document.getElementById("panel-keypoints-section"),
    panelKeypoints: document.getElementById("panel-keypoints"),
    panelOperationSection: document.getElementById("panel-operation-section"),
    panelOperationBadge: document.getElementById("panel-operation-badge"),
    panelMergeSection: document.getElementById("panel-merge-section"),
    panelMergeBranches: document.getElementById("panel-merge-branches"),
    panelSql: document.getElementById("panel-sql"),
    panelRisks: document.getElementById("panel-risks"),
    tabButtons: Array.prototype.slice.call(document.querySelectorAll(".panel-tab")),
    tabContents: Array.prototype.slice.call(document.querySelectorAll(".tab-content")),
    tabRisksBtn: document.getElementById("tab-btn-risks"),
    tabRisksCount: document.getElementById("tab-count-risks"),
    btnLayoutLr: document.getElementById("btn-layout-lr"),
    btnLayoutTb: document.getElementById("btn-layout-tb"),
    btnFit: document.getElementById("btn-fit"),
    btnOpsToggle: document.getElementById("ops-toggle"),
    btnOpsToggleCount: document.getElementById("ops-toggle-count"),
    panelResizer: document.getElementById("panel-resizer"),
  };

  populateSummary();

  if (state.hasOps) {
    dom.btnOpsToggle.style.display = "";
    dom.btnOpsToggleCount.textContent = String(countOpsNodes());
    updateOpsIndicator();
  }

  var tooltip = document.createElement("div");
  tooltip.className = "graph-tooltip";
  document.body.appendChild(tooltip);

  var cy = buildGraph();
  window._cy = cy;

  bindUi();
  initPanelResizer();
  applyLaneLayout();

  // Track actual header height so CSS offsets never get out of sync
  (function () {
    var header = document.querySelector(".summary-header");
    if (!header || typeof ResizeObserver === "undefined") return;
    function syncHeaderHeight() {
      document.documentElement.style.setProperty("--header-h", header.offsetHeight + "px");
    }
    syncHeaderHeight();
    new ResizeObserver(syncHeaderHeight).observe(header);
  }());

  setTimeout(function () {
    cy.fit(40);
  }, 350);

  function normalizeAnalysis(data) {
    var metadata = data && data.metadata ? data.metadata : {};
    var nodes = Array.isArray(data && data.nodes) ? data.nodes.map(normalizeNode) : [];
    var edges = Array.isArray(data && data.edges) ? data.edges.map(normalizeEdge) : [];
    var riskCount = nodes.reduce(function (sum, node) {
      return sum + node.risks.length;
    }, 0);

    metadata.title = metadata.title || "SQL Explainer";
    metadata.summary = metadata.summary || "Interactive SQL flow explainer";
    metadata.nodeCount = nodes.length;
    metadata.edgeCount = edges.length;
    metadata.riskCount = riskCount;
    metadata.parseGaps = Array.isArray(metadata.parseGaps) ? metadata.parseGaps : [];

    return {
      metadata: metadata,
      nodes: nodes,
      edges: edges,
    };
  }

  function normalizeNode(node) {
    var normalized = Object.assign({}, node);
    normalized.id = normalized.id || normalized.label || "node_" + Math.random().toString(36).slice(2);
    normalized.label = normalized.label || normalized.id;
    normalized.type = normalized.type || "transform_cte";
    normalized.lane = normalized.lane === "ops" ? "ops" : "data";
    normalized.what = normalized.what || "No description available.";
    normalized.why = normalized.why || "Business purpose not provided.";
    normalized.keyPoints = Array.isArray(normalized.keyPoints) ? normalized.keyPoints : [];
    normalized.columnsOut = Array.isArray(normalized.columnsOut) ? normalized.columnsOut : [];
    normalized.risks = Array.isArray(normalized.risks) ? normalized.risks : [];
    normalized.mergeBranches = Array.isArray(normalized.mergeBranches) ? normalized.mergeBranches : [];
    normalized.displayLabel = getDisplayNodeName(normalized);
    normalized.isSubquery = Boolean(normalized.isSubquery);
    return normalized;
  }

  function normalizeEdge(edge) {
    return {
      source: edge.source,
      target: edge.target,
      type: edge.type || null,
      label: edge.label || null,
    };
  }

  function countOpsNodes() {
    return analysisData.nodes.filter(function (node) {
      return node.lane === "ops";
    }).length;
  }

  function populateSummary() {
    dom.title.textContent = analysisData.metadata.title;
    dom.summary.textContent = analysisData.metadata.summary;
    dom.statNodes.textContent = String(analysisData.metadata.nodeCount);
    dom.statEdges.textContent = String(analysisData.metadata.edgeCount);
    dom.statRisks.textContent = String(analysisData.metadata.riskCount);
  }

  function buildGraph() {
    var elements = buildElements();
    return cytoscape({
      container: dom.cy,
      elements: elements,
      wheelSensitivity: 0.2,
      boxSelectionEnabled: false,
      minZoom: 0.25,
      maxZoom: 2.5,
      layout: { name: "preset" },
      style: buildStyles(),
    });
  }

  function buildElements() {
    var nodes = analysisData.nodes.map(function (node) {
      return { data: Object.assign({}, node) };
    });

    if (state.hasOps) {
      nodes.push({
        data: {
          id: "ops-band-bg",
          label: "Ops / Run Control",
          displayLabel: "Ops / Run Control",
          type: "ops_band_bg",
          lane: "ops",
        }
      });
    }

    var edges = analysisData.edges.map(function (edge) {
      return { data: Object.assign({}, edge) };
    });

    return { nodes: nodes, edges: edges };
  }

  function buildStyles() {
    return [
      {
        selector: "node",
        style: {
          label: "data(displayLabel)",
          "text-valign": "center",
          "text-halign": "center",
          color: "#fff",
          "font-family": '"JetBrains Mono", monospace',
          "font-size": 13,
          "font-weight": 600,
          "text-wrap": "wrap",
          "text-max-width": 160,
          width: "label",
          height: 52,
          padding: 22,
          shape: "roundrectangle",
          "border-width": 0,
          "text-outline-width": 0,
          "overlay-opacity": 0,
          "transition-property": "shadow-blur, shadow-opacity, border-width",
          "transition-duration": "200ms",
        }
      },
      { selector: 'node[type="source_table"]',  style: { "background-color": "#0A6E97", shape: "barrel" } },
      { selector: 'node[type="filter_cte"]',    style: { "background-color": "#1A7D3E" } },
      { selector: 'node[type="transform_cte"]', style: { "background-color": "#B87E0D", shape: "tag" } },
      { selector: 'node[type="aggregate_cte"]', style: { "background-color": "#C45E18", shape: "hexagon" } },
      { selector: 'node[type="final_output"]',  style: { "background-color": "#5B47A6" } },
      { selector: 'node[type="target_table"]',  style: { "background-color": "#A62B1F", shape: "cut-rectangle" } },
      {
        selector: "#ops-band-bg",
        style: {
          "background-color": "#9B876E",
          "background-opacity": 0.06,
          "border-width": 1,
          "border-color": "#E5DFD6",
          "border-style": "dashed",
          shape: "roundrectangle",
          label: "data(displayLabel)",
          "text-valign": "top",
          "text-halign": "center",
          "text-margin-y": -6,
          color: "#9E9790",
          "font-family": '"DM Sans", sans-serif',
          "font-size": 11,
          "font-weight": 600,
          "z-index": -1,
          "overlay-opacity": 0,
        }
      },
      {
        selector: "edge",
        style: {
          width: 2,
          "curve-style": "bezier",
          "target-arrow-shape": "triangle",
          "arrow-scale": 1,
          "line-color": "#A8A09A",
          "target-arrow-color": "#A8A09A",
          "label": "data(label)",
          color: "#8B837B",
          "font-family": '"JetBrains Mono", monospace',
          "font-size": 10,
          "text-rotation": "autorotate",
          "text-background-color": "#FAF7F2",
          "text-background-opacity": 0.9,
          "text-background-padding": 2,
          "text-outline-width": 0,
        }
      },
      {
        selector: 'edge[type="correlated"]',
        style: {
          "line-style": "dashed",
          "line-color": "#B87E0D",
          "target-arrow-color": "#B87E0D",
        }
      },
      {
        selector: 'edge[type="filter_dep"]',
        style: {
          "line-style": "dashed",
          "line-color": "#9E9790",
          "target-arrow-color": "#9E9790",
        }
      },
      {
        selector: 'edge[type="control_dep"]',
        style: {
          "line-style": "dashed",
          "line-color": "#A62B1F",
          "target-arrow-color": "#A62B1F",
        }
      },
      {
        selector: ".hovered:not(.active-node)",
        style: {
          "shadow-blur": 14,
          "shadow-opacity": 0.35,
          "shadow-offset-x": 0,
          "shadow-offset-y": 3,
          "shadow-color": "#555555",
        }
      },
      {
        selector: ".active-node",
        style: {
          "border-width": 3,
          "border-color": "rgba(255,255,255,0.85)",
          "shadow-blur": 22,
          "shadow-opacity": 0.6,
          "shadow-offset-x": 0,
          "shadow-offset-y": 0,
          "shadow-color": "#888888",
        }
      },
      { selector: '.active-node[type="source_table"]',  style: { "shadow-color": "#0A6E97" } },
      { selector: '.active-node[type="filter_cte"]',    style: { "shadow-color": "#1A7D3E" } },
      { selector: '.active-node[type="transform_cte"]', style: { "shadow-color": "#B87E0D" } },
      { selector: '.active-node[type="aggregate_cte"]', style: { "shadow-color": "#C45E18" } },
      { selector: '.active-node[type="final_output"]',  style: { "shadow-color": "#5B47A6" } },
      { selector: '.active-node[type="target_table"]',  style: { "shadow-color": "#A62B1F" } },
      {
        selector: ".active-edge",
        style: {
          width: 3,
          "line-color": "#0A6E97",
          "target-arrow-color": "#0A6E97",
        }
      },
      {
        selector: ".dimmed",
        style: {
          "opacity": 0.12,
        }
      }
    ];
  }

  function bindUi() {
    dom.panelClose.addEventListener("click", closeSidePanel);
    dom.btnLayoutLr.addEventListener("click", function () { setLayout("LR"); });
    dom.btnLayoutTb.addEventListener("click", function () { setLayout("TB"); });
    dom.btnFit.addEventListener("click", fitGraph);
    dom.btnOpsToggle.addEventListener("click", toggleOps);

    dom.tabButtons.forEach(function (button) {
      button.addEventListener("click", function () {
        switchTab(button.getAttribute("data-tab"));
      });
    });

    window.addEventListener("resize", syncGraphOffsetWithPanel);
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape") {
        closeSidePanel();
      }
    });

    var opsBgDragState = null;

    cy.on("grab", "#ops-band-bg", function () {
      var bgPos = cy.getElementById("ops-band-bg").position();
      var nodePositions = {};
      cy.nodes('[lane="ops"]').not("#ops-band-bg").forEach(function (node) {
        nodePositions[node.id()] = { x: node.position("x"), y: node.position("y") };
      });
      opsBgDragState = { bgX: bgPos.x, bgY: bgPos.y, nodePositions: nodePositions };
      dom.cy.style.cursor = "grabbing";
    });

    cy.on("drag", "#ops-band-bg", function () {
      if (!opsBgDragState) { return; }
      var bgNode = cy.getElementById("ops-band-bg");
      var dx = bgNode.position("x") - opsBgDragState.bgX;
      var dy = bgNode.position("y") - opsBgDragState.bgY;
      cy.nodes('[lane="ops"]').not("#ops-band-bg").forEach(function (node) {
        var start = opsBgDragState.nodePositions[node.id()];
        if (!start) { return; }
        node.position({ x: start.x + dx, y: start.y + dy });
      });
    });

    cy.on("free", "#ops-band-bg", function () {
      opsBgDragState = null;
      dom.cy.style.cursor = "";
    });

    cy.on("mouseover", "#ops-band-bg", function () {
      dom.cy.style.cursor = "grab";
    });

    cy.on("mouseout", "#ops-band-bg", function () {
      if (!opsBgDragState) { dom.cy.style.cursor = ""; }
    });

    cy.on("tap", "node", function (event) {
      var node = event.target;
      if (node.id() === "ops-band-bg") {
        return;
      }
      highlightSelection(node);
      openSidePanel(node.data());
    });

    cy.on("tap", function (event) {
      if (event.target === cy) {
        clearSelection();
        closeSidePanel();
      }
    });

    cy.on("mouseover", "node", function (event) {
      if (event.target.id() === "ops-band-bg") {
        return;
      }
      event.target.addClass("hovered");
      tooltip.textContent = event.target.data("displayLabel") + " (" + getHoverNodeType(event.target.data()) + ")";
      updateTooltipPosition(event.renderedPosition);
      tooltip.classList.add("visible");
    });

    cy.on("mousemove", "node", function (event) {
      if (event.target.id() === "ops-band-bg") {
        return;
      }
      updateTooltipPosition(event.renderedPosition);
    });

    cy.on("mouseout", "node", function (event) {
      event.target.removeClass("hovered");
      tooltip.classList.remove("visible");
    });
  }

  function updateTooltipPosition(renderedPosition) {
    var rect = dom.cy.getBoundingClientRect();
    tooltip.style.left = String(rect.left + renderedPosition.x + 15) + "px";
    tooltip.style.top = String(rect.top + renderedPosition.y + 15) + "px";
  }

  function initPanelResizer() {
    if (!dom.panelResizer) {
      return;
    }

    var dragging = false;

    dom.panelResizer.addEventListener("mousedown", function (event) {
      if (window.innerWidth <= 900) {
        return;
      }
      dragging = true;
      dom.panelResizer.classList.add("dragging");
      document.addEventListener("mousemove", onMove);
      document.addEventListener("mouseup", onUp);
      event.preventDefault();
    });

    function onMove(event) {
      if (!dragging) {
        return;
      }
      var maxWidth = window.innerWidth * 0.8;
      var width = Math.max(320, Math.min(maxWidth, window.innerWidth - event.clientX));
      dom.sidePanel.style.width = String(width) + "px";
      syncGraphOffsetWithPanel();
    }

    function onUp() {
      dragging = false;
      dom.panelResizer.classList.remove("dragging");
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
    }
  }

  function syncGraphOffsetWithPanel() {
    if (!dom.sidePanel.classList.contains("open") || window.innerWidth <= 900) {
      dom.graphContainer.style.right = "";
      return;
    }
    var width = parseInt(dom.sidePanel.style.width, 10) || 420;
    dom.graphContainer.style.right = String(width) + "px";
  }

  function setLayout(direction) {
    state.currentRankDir = direction;
    dom.btnLayoutLr.classList.toggle("active", direction === "LR");
    dom.btnLayoutTb.classList.toggle("active", direction === "TB");
    applyLaneLayout();
  }

  function fitGraph() {
    cy.fit(40);
  }

  function toggleOps() {
    state.opsMode = state.opsMode === "data-only" ? "expanded" : "data-only";
    dom.btnOpsToggle.classList.toggle("active", state.opsMode === "expanded");
    applyLaneLayout();
  }

  function applyLaneLayout() {
    if (!state.hasOps || state.opsMode === "data-only") {
      layoutDataOnly();
    } else {
      layoutExpanded();
    }
    updateOpsIndicator();
  }

  function layoutDataOnly() {
    cy.nodes('[lane="ops"]').hide();
    cy.nodes('[lane="data"]').show();

    cy.edges().forEach(function (edge) {
      var sourceLane = edge.source().data("lane");
      var targetLane = edge.target().data("lane");
      if (sourceLane === "ops" || targetLane === "ops") {
        edge.hide();
      } else {
        edge.show();
      }
    });

    var layoutName = typeof cytoscapeDagre !== "undefined" ? "dagre" : "breadthfirst";
    cy.layout({
      name: layoutName,
      rankDir: state.currentRankDir,
      nodeSep: 60,
      rankSep: 100,
      padding: 40,
      fit: true,
      animate: true,
      animationDuration: 300,
    }).run();
  }

  function layoutExpanded() {
    if (typeof dagre === "undefined") {
      cy.nodes().show();
      cy.edges().show();
      layoutDataOnly();
      return;
    }

    var BAND_GAP = 80;
    var BAND_PAD = 30;
    var bgNode = cy.getElementById("ops-band-bg");
    var dataNodes = cy.nodes('[lane="data"]');
    var opsNodes = cy.nodes('[lane="ops"]').not("#ops-band-bg");

    if (opsNodes.empty()) {
      layoutDataOnly();
      return;
    }

    cy.elements().show();

    var dataGraph = new dagre.graphlib.Graph();
    dataGraph.setGraph({ rankdir: state.currentRankDir, nodesep: 60, ranksep: 100 });
    dataGraph.setDefaultEdgeLabel(function () { return {}; });

    dataNodes.forEach(function (node) {
      dataGraph.setNode(node.id(), { width: node.outerWidth(), height: node.outerHeight() });
    });
    cy.edges().forEach(function (edge) {
      if (edge.source().data("lane") === "data" && edge.target().data("lane") === "data") {
        dataGraph.setEdge(edge.source().id(), edge.target().id());
      }
    });
    dagre.layout(dataGraph);

    var opsGraph = new dagre.graphlib.Graph();
    opsGraph.setGraph({ rankdir: state.currentRankDir, nodesep: 60, ranksep: 100 });
    opsGraph.setDefaultEdgeLabel(function () { return {}; });

    opsNodes.forEach(function (node) {
      opsGraph.setNode(node.id(), { width: node.outerWidth(), height: node.outerHeight() });
    });
    cy.edges().forEach(function (edge) {
      if (edge.source().data("lane") === "ops" && edge.target().data("lane") === "ops") {
        opsGraph.setEdge(edge.source().id(), edge.target().id());
      }
    });
    dagre.layout(opsGraph);

    var dataMax = -Infinity;
    var opsMin = Infinity;

    if (state.currentRankDir === "LR") {
      dataGraph.nodes().forEach(function (id) {
        var node = dataGraph.node(id);
        dataMax = Math.max(dataMax, node.y + node.height / 2);
      });
      opsGraph.nodes().forEach(function (id) {
        var node = opsGraph.node(id);
        opsMin = Math.min(opsMin, node.y - node.height / 2);
      });
    } else {
      dataGraph.nodes().forEach(function (id) {
        var node = dataGraph.node(id);
        dataMax = Math.max(dataMax, node.x + node.width / 2);
      });
      opsGraph.nodes().forEach(function (id) {
        var node = opsGraph.node(id);
        opsMin = Math.min(opsMin, node.x - node.width / 2);
      });
    }

    var shift = dataMax + BAND_GAP - opsMin;
    var offsetX = state.currentRankDir === "LR" ? 0 : shift;
    var offsetY = state.currentRankDir === "LR" ? shift : 0;

    dataNodes.forEach(function (node) {
      var position = dataGraph.node(node.id());
      node.animate({ position: { x: position.x, y: position.y } }, { duration: 300 });
    });

    opsNodes.forEach(function (node) {
      var position = opsGraph.node(node.id());
      node.animate(
        { position: { x: position.x + offsetX, y: position.y + offsetY } },
        { duration: 300 }
      );
    });

    var minX = Infinity;
    var maxX = -Infinity;
    var minY = Infinity;
    var maxY = -Infinity;

    opsNodes.forEach(function (node) {
      var position = opsGraph.node(node.id());
      var targetX = position.x + offsetX;
      var targetY = position.y + offsetY;
      minX = Math.min(minX, targetX - position.width / 2);
      maxX = Math.max(maxX, targetX + position.width / 2);
      minY = Math.min(minY, targetY - position.height / 2);
      maxY = Math.max(maxY, targetY + position.height / 2);
    });

    if (bgNode.nonempty()) {
      bgNode.position({
        x: (minX + maxX) / 2,
        y: (minY + maxY) / 2,
      });
      bgNode.style({
        width: (maxX - minX) + 2 * BAND_PAD,
        height: (maxY - minY) + 2 * BAND_PAD,
      });
      bgNode.show();
    }

    setTimeout(function () {
      cy.fit(40);
    }, 320);
  }

  function updateOpsIndicator() {
    if (!state.hasOps) {
      dom.opsIndicator.style.display = "none";
      return;
    }
    dom.opsIndicator.style.display = "";
    if (state.opsMode === "expanded") {
      dom.opsIndicator.classList.add("expanded");
      dom.opsIndicatorText.textContent = "ops expanded";
    } else {
      dom.opsIndicator.classList.remove("expanded");
      dom.opsIndicatorText.textContent = "main path only";
    }
  }

  function openSidePanel(nodeData) {
    dom.panelTypeBadge.textContent = getDisplayNodeType(nodeData);
    dom.panelTypeBadge.className = "node-type-badge badge-" + nodeData.type;
    dom.panelNodeName.textContent = getDisplayNodeName(nodeData);

    if (nodeData.alias && nodeData.alias !== nodeData.label) {
      dom.panelAlias.textContent = "Alias: " + nodeData.alias;
      dom.panelAlias.style.display = "";
    } else {
      dom.panelAlias.style.display = "none";
      dom.panelAlias.textContent = "";
    }

    dom.panelPurpose.textContent = nodeData.why || nodeData.what;
    dom.panelWhat.textContent = nodeData.what;
    dom.panelWhy.textContent = nodeData.why;

    renderKeyPoints(nodeData.keyPoints || []);
    renderOperation(nodeData);
    renderSql(nodeData);
    renderRisks(nodeData);

    switchTab("overview");
    dom.sidePanel.classList.add("open");
    dom.graphContainer.classList.add("panel-open");
    syncGraphOffsetWithPanel();

    // Stagger-reveal panel sections after panel begins sliding in
    var revealEls = Array.prototype.slice.call(
      dom.sidePanel.querySelectorAll(".panel-header, .panel-tabs, .panel-section")
    );
    revealEls.forEach(function (el) {
      el.classList.remove("section-reveal");
      void el.offsetWidth; // force reflow to restart animation
    });
    revealEls.forEach(function (el, i) {
      el.style.animationDelay = (60 + i * 50) + "ms";
      el.classList.add("section-reveal");
    });
  }

  function closeSidePanel() {
    dom.sidePanel.classList.remove("open");
    dom.graphContainer.classList.remove("panel-open");
    dom.graphContainer.style.right = "";
  }

  function renderKeyPoints(keyPoints) {
    if (!keyPoints.length) {
      dom.panelKeypointsSection.style.display = "none";
      dom.panelKeypoints.innerHTML = "";
      return;
    }

    dom.panelKeypointsSection.style.display = "";
    dom.panelKeypoints.innerHTML = keyPoints.map(function (item) {
      var labelClass = "kp-" + String(item.label || "note").toLowerCase().replace(/[^a-z0-9]+/g, "-");
      return [
        '<div class="key-point">',
        '<span class="key-point-label ' + labelClass + '">' + escapeHtml(item.label || "Note") + "</span>",
        '<span class="key-point-text">' + escapeHtml(item.text || "") + "</span>",
        "</div>"
      ].join("");
    }).join("");
  }

  function renderOperation(nodeData) {
    if (nodeData.type === "target_table" && nodeData.operation) {
      dom.panelOperationBadge.textContent = nodeData.operation;
      dom.panelOperationSection.style.display = "";
    } else {
      dom.panelOperationSection.style.display = "none";
      dom.panelOperationBadge.textContent = "";
    }

    if (nodeData.mergeBranches && nodeData.mergeBranches.length) {
      dom.panelMergeBranches.innerHTML = nodeData.mergeBranches.map(function (branch) {
        return [
          '<div class="merge-branch">',
          '<div class="merge-branch-condition">' + escapeHtml(branch.condition || "") + "</div>",
          '<div class="merge-branch-action">' + escapeHtml(branch.action || "") + "</div>",
          "</div>"
        ].join("");
      }).join("");
      dom.panelMergeSection.style.display = "";
    } else {
      dom.panelMergeSection.style.display = "none";
      dom.panelMergeBranches.innerHTML = "";
    }
  }

  function renderSql(nodeData) {
    var sqlText;
    if (nodeData.type === "source_table") {
      sqlText = buildSourceRelationPreview(nodeData);
    } else if (nodeData.type === "target_table") {
      sqlText = nodeData.sql || buildTargetRelationPreview(nodeData);
    } else {
      sqlText = nodeData.sql || "-- no SQL available";
    }
    dom.panelSql.innerHTML = highlightSQL(sqlText);
  }

  function renderRisks(nodeData) {
    if (!nodeData.risks || !nodeData.risks.length) {
      dom.tabRisksBtn.style.display = "none";
      dom.tabRisksCount.textContent = "0";
      dom.panelRisks.innerHTML = '<span class="empty-state">No risk flags.</span>';
      return;
    }

    dom.tabRisksBtn.style.display = "";
    dom.tabRisksCount.textContent = String(nodeData.risks.length);
    dom.panelRisks.innerHTML = nodeData.risks.map(function (risk) {
      var severity = classifyRiskSeverity(risk);
      return [
        '<div class="risk-badge ' + severity + '">',
        '<span class="risk-icon">!</span>',
        "<span>" + escapeHtml(risk) + "</span>",
        "</div>"
      ].join("");
    }).join("");
  }

  function switchTab(tabName) {
    if (tabName === "risks" && dom.tabRisksBtn.style.display === "none") {
      tabName = "overview";
    }

    dom.tabButtons.forEach(function (button) {
      button.classList.toggle("active", button.getAttribute("data-tab") === tabName);
    });
    dom.tabContents.forEach(function (content) {
      content.classList.toggle("active", content.id === "tab-content-" + tabName);
    });
  }

  function buildSourceRelationPreview(nodeData) {
    var lines = ["-- source table: " + nodeData.label];
    if (!nodeData.columnsOut.length) {
      lines.push("-- columns: unknown");
    } else {
      lines.push("-- columns:");
      nodeData.columnsOut.forEach(function (col) {
        lines.push("--   " + col);
      });
    }
    return lines.join("\n");
  }

  function buildTargetRelationPreview(nodeData) {
    var lines = ["-- target relation: " + nodeData.label];
    if (nodeData.operation) {
      lines.push("-- operation: " + nodeData.operation);
    }
    if (!nodeData.columnsOut.length) {
      lines.push("-- columns: unknown");
    } else {
      lines.push("-- columns:");
      nodeData.columnsOut.forEach(function (col) {
        lines.push("--   " + col);
      });
    }
    return lines.join("\n");
  }

  function clearSelection() {
    cy.nodes().removeClass("active-node");
    cy.edges().removeClass("active-edge");
    cy.elements().removeClass("dimmed");
  }

  function highlightSelection(node) {
    clearSelection();
    node.addClass("active-node");
    node.connectedEdges().addClass("active-edge");

    var relevant = cy.collection()
      .merge(node)
      .merge(node.incomers())
      .merge(node.outgoers());
    cy.elements().not(relevant).not("#ops-band-bg").addClass("dimmed");
  }

  function getDisplayNodeName(nodeData) {
    return nodeData.label;
  }

  function getDisplayNodeType(nodeData) {
    var prettyType = {
      source_table: "Source Table",
      filter_cte: "Filter CTE",
      transform_cte: "Transform CTE",
      aggregate_cte: "Aggregate CTE",
      final_output: "Final Output",
      target_table: "Target Table",
    };
    var baseType = prettyType[nodeData.type] || String(nodeData.type || "Node").replace(/_/g, " ");
    return nodeData.isSubquery ? baseType.replace(/\bCTE\b/i, "Subquery") : baseType;
  }

  function getHoverNodeType(nodeData) {
    return getDisplayNodeType(nodeData);
  }

  function classifyRiskSeverity(riskText) {
    return /(destructive|delete|overwrite|duplicate|broad write|no idempotency|missing transaction|read\/write coupling)/i.test(riskText)
      ? "critical"
      : "";
  }

  function escapeHtml(text) {
    return String(text)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function highlightSQL(sql) {
    function escapeSql(text) {
      return text
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
    }

    var source = String(sql || "");
    var rendered = escapeSql(source);
    var tokens = [];

    function stash(html) {
      var key = "@@SQLTOK_" + tokens.length + "@@";
      tokens.push({ key: key, html: html });
      return key;
    }

    function replaceAllChunks(input, regex, renderer) {
      return input.replace(regex, function (match) {
        return stash(renderer(match));
      });
    }

    rendered = replaceAllChunks(rendered, /(--[^\n]*)/g, function (match) {
      return '<span class="sql-comment">' + match + "</span>";
    });
    rendered = replaceAllChunks(rendered, /('(?:[^'\\]|\\.)*')/g, function (match) {
      return '<span class="sql-string">' + match + "</span>";
    });

    [
      "GROUP BY", "ORDER BY", "PARTITION BY",
      "INNER JOIN", "LEFT OUTER JOIN", "RIGHT OUTER JOIN", "FULL OUTER JOIN",
      "LEFT JOIN LATERAL", "CROSS JOIN LATERAL",
      "LEFT JOIN", "RIGHT JOIN", "CROSS JOIN",
      "IS NOT NULL", "IS NULL",
      "NOT IN", "NOT EXISTS", "NOT BETWEEN", "NOT LIKE",
      "UNION ALL", "EXCEPT ALL", "INTERSECT ALL",
      "INSERT INTO", "DELETE FROM", "MERGE INTO", "CREATE TABLE", "CREATE VIEW",
      "CREATE PROCEDURE", "ALTER TABLE", "DROP TABLE",
      "WITH RECURSIVE"
    ].forEach(function (keyword) {
      rendered = replaceAllChunks(rendered, new RegExp("\\b(" + keyword + ")\\b", "gi"), function (match) {
        return '<span class="sql-keyword">' + match + "</span>";
      });
    });

    [
      "SELECT", "FROM", "WHERE", "AND", "OR", "NOT", "IN", "EXISTS",
      "BETWEEN", "LIKE", "AS", "ON", "JOIN", "WITH", "HAVING", "LIMIT",
      "OFFSET", "DISTINCT", "ALL", "UNION", "EXCEPT", "INTERSECT",
      "CASE", "WHEN", "THEN", "ELSE", "END", "BEGIN", "OVER", "ROWS", "RANGE",
      "INSERT", "UPDATE", "DELETE", "MERGE", "CREATE", "ALTER", "DROP", "SET",
      "VALUES", "INTO", "TABLE", "VIEW", "INDEX", "IF", "RECURSIVE",
      "ASC", "DESC", "NULLS", "FIRST", "LAST", "LATERAL", "PIVOT", "UNNEST",
      "TRUE", "FALSE", "NULL", "DEFAULT", "CASCADE", "RETURNS", "PROCEDURE", "DECLARE",
      "INNER", "LEFT", "RIGHT", "FULL", "OUTER", "CROSS", "NATURAL"
    ].forEach(function (keyword) {
      rendered = replaceAllChunks(rendered, new RegExp("\\b(" + keyword + ")\\b", "gi"), function (match) {
        return '<span class="sql-keyword">' + match + "</span>";
      });
    });

    [
      "SUM", "COUNT", "AVG", "MIN", "MAX", "COALESCE", "NULLIF", "CAST",
      "EXTRACT", "DATE_TRUNC", "DATE_DIFF", "DATE_ADD", "DATE_SUB",
      "ROW_NUMBER", "RANK", "DENSE_RANK", "NTILE", "LAG", "LEAD",
      "FIRST_VALUE", "LAST_VALUE", "NTH_VALUE",
      "STRING_AGG", "ARRAY_AGG", "LISTAGG",
      "IFNULL", "IIF", "NVL", "NVL2", "DECODE",
      "CONCAT", "LENGTH", "UPPER", "LOWER", "TRIM", "LTRIM", "RTRIM",
      "SUBSTRING", "SUBSTR", "REPLACE", "REGEXP_REPLACE", "REGEXP_EXTRACT",
      "ROUND", "FLOOR", "CEIL", "CEILING", "ABS", "MOD", "POWER",
      "CURRENT_DATE", "CURRENT_TIMESTAMP", "NOW", "GETDATE",
      "TO_CHAR", "TO_DATE", "TO_NUMBER", "PARSE_DATE", "FORMAT_DATE"
    ].forEach(function (fnName) {
      rendered = replaceAllChunks(rendered, new RegExp("\\b(" + fnName + ")\\b", "gi"), function (match) {
        return '<span class="sql-function">' + match + "</span>";
      });
    });

    rendered = replaceAllChunks(rendered, /\b(\d+\.?\d*)\b/g, function (match) {
      return '<span class="sql-number">' + match + "</span>";
    });
    rendered = replaceAllChunks(rendered, /(&lt;&gt;|!=|&lt;=|&gt;=|&lt;|&gt;|::|=|\|\|)/g, function (match) {
      return '<span class="sql-operator">' + match + "</span>";
    });

    tokens.forEach(function (token) {
      rendered = rendered.replaceAll(token.key, token.html);
    });

    var probe = document.createElement("div");
    probe.innerHTML = rendered;
    return probe.textContent === source ? rendered : escapeSql(source);
  }
})();
