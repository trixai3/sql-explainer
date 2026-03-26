# Design System Reference

Complete CSS design tokens for the SQL Explainer. Copy this entire `:root` block into the generated HTML and use these tokens consistently.

## Table of Contents
1. [Color Palette](#color-palette)
2. [Node Type Colors](#node-type-colors)
3. [Typography](#typography)
4. [Spacing & Layout](#spacing--layout)
5. [Shadows & Depth](#shadows--depth)
6. [Animations & Transitions](#animations--transitions)
7. [Graph & Panel Layout](#graph--panel-layout)
8. [Responsive Breakpoints](#responsive-breakpoints)
9. [Scrollbar & Background](#scrollbar--background)

---

## Color Palette

```css
:root {
  /* --- BACKGROUNDS --- */
  --color-bg:             #FAF7F2;       /* warm off-white */
  --color-bg-warm:        #F5F0E8;       /* slightly warmer for side panel */
  --color-bg-code:        #1E1E2E;       /* deep indigo-charcoal for SQL blocks */
  --color-text:           #2C2A28;       /* dark charcoal, easy on eyes */
  --color-text-secondary: #6B6560;       /* warm gray for secondary text */
  --color-text-muted:     #9E9790;       /* muted for labels, badges */
  --color-border:         #E5DFD6;       /* subtle warm border */
  --color-border-light:   #EEEBE5;       /* lighter border for cards */
  --color-surface:        #FFFFFF;       /* card / panel surfaces */
  --color-surface-warm:   #FDF9F3;       /* warm card surface */

  /* --- ACCENT: teal (data/analytics feel) --- */
  --color-accent:         #2A7B9B;
  --color-accent-hover:   #236A86;
  --color-accent-light:   #E4F2F7;
  --color-accent-muted:   #6BA8BF;

  /* --- SEMANTIC --- */
  --color-success:        #2D8B55;
  --color-success-light:  #E8F5EE;
  --color-warning:        #D4A843;
  --color-warning-light:  #FDF5E3;
  --color-error:          #C93B3B;
  --color-error-light:    #FDE8E8;
  --color-info:           #2A7B9B;
  --color-info-light:     #E4F2F7;

  /* --- OPS BAND (dual-lane DAG) --- */
  --color-ops-band-bg:     rgba(155, 135, 110, 0.06);  /* very subtle warm tint behind ops nodes */
  --color-ops-band-border: #E5DFD6;                     /* dashed border around ops band */
}
```

**Rules:**
- The side panel uses `--color-bg-warm` background
- The graph area uses `--color-bg` background
- SQL code blocks always use `--color-bg-code` with light text
- Warning/risk badges use `--color-warning` / `--color-error`

---

## Node Type Colors

Each node type in the DAG has a distinctive color used for the Cytoscape node fill, the side panel type badge, and the legend.

```css
:root {
  /* --- NODE TYPES (per IDEA.md spec) --- */
  --node-source:     #2A7B9B;    /* blue — source tables */
  --node-filter:     #2D8B55;    /* green — filter CTEs */
  --node-transform:  #D4A843;    /* yellow/golden — transform CTEs */
  --node-aggregate:  #D97B3F;    /* orange — aggregate CTEs */
  --node-final:      #7B6DAA;    /* purple — final output */
  --node-target:     #B85C4B;    /* red/terracotta — written or materialized target tables */

  /* Lighter tints for background fills in side panel badges */
  --node-source-light:    #E4F2F7;
  --node-filter-light:    #E8F5EE;
  --node-transform-light: #FDF5E3;
  --node-aggregate-light: #FDE8D6;
  --node-final-light:     #F0ECF5;
  --node-target-light:    #F7E7E3;
}
```

**Cytoscape node styling pattern:**
```javascript
// In Cytoscape stylesheet
{
  selector: 'node[type="source_table"]',
  style: { 'background-color': '#2A7B9B', 'color': '#fff' }
},
{
  selector: 'node[type="filter_cte"]',
  style: { 'background-color': '#2D8B55', 'color': '#fff' }
},
{
  selector: 'node[type="transform_cte"]',
  style: { 'background-color': '#D4A843', 'color': '#fff' }
},
{
  selector: 'node[type="aggregate_cte"]',
  style: { 'background-color': '#D97B3F', 'color': '#fff' }
},
{
  selector: 'node[type="final_output"]',
  style: { 'background-color': '#7B6DAA', 'color': '#fff' }
},
{
  selector: 'node[type="target_table"]',
  style: { 'background-color': '#B85C4B', 'color': '#fff' }
}
```

---

## Typography

```css
:root {
  /* --- FONTS --- */
  --font-display:  'Bricolage Grotesque', Georgia, serif;
  --font-body:     'DM Sans', -apple-system, sans-serif;
  --font-mono:     'JetBrains Mono', 'Fira Code', 'Consolas', monospace;

  /* --- TYPE SCALE (1.25 ratio) --- */
  --text-xs:   0.75rem;    /* 12px — labels, badges */
  --text-sm:   0.875rem;   /* 14px — secondary text, code */
  --text-base: 1rem;       /* 16px — body text */
  --text-lg:   1.125rem;   /* 18px — lead paragraphs */
  --text-xl:   1.25rem;    /* 20px — panel headings */
  --text-2xl:  1.5rem;     /* 24px — section titles */
  --text-3xl:  1.875rem;   /* 30px — page subtitle */
  --text-4xl:  2.25rem;    /* 36px — page title */

  /* --- LINE HEIGHTS --- */
  --leading-tight:  1.15;  /* headings */
  --leading-snug:   1.3;   /* subheadings */
  --leading-normal: 1.6;   /* body text */
  --leading-code:   1.7;   /* code blocks */
}
```

**Google Fonts link (put in `<head>`):**
```html
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,400;12..96,600;12..96,700;12..96,800&family=DM+Sans:ital,opsz,wght@0,9..40,300;0,9..40,400;0,9..40,500;0,9..40,600;0,9..40,700;1,9..40,400;1,9..40,500&family=JetBrains+Mono:wght@400;500;600&display=swap" rel="stylesheet">
```

**Rules:**
- Page title: `--text-4xl`, font-display, weight 700
- Panel node name: `--text-xl`, font-display, weight 600
- Body text: `--text-base`, font-body, `--leading-normal`
- SQL code: `--text-sm`, font-mono, `--leading-code`
- Labels/badges: `--text-xs`, font-mono, uppercase, letter-spacing 0.05em

---

## Spacing & Layout

```css
:root {
  --space-1:  0.25rem;   /* 4px */
  --space-2:  0.5rem;    /* 8px */
  --space-3:  0.75rem;   /* 12px */
  --space-4:  1rem;      /* 16px */
  --space-5:  1.25rem;   /* 20px */
  --space-6:  1.5rem;    /* 24px */
  --space-8:  2rem;      /* 32px */
  --space-10: 2.5rem;    /* 40px */
  --space-12: 3rem;      /* 48px */
  --space-16: 4rem;      /* 64px */

  --radius-sm:  8px;
  --radius-md:  12px;
  --radius-lg:  16px;
  --radius-full: 9999px;
}
```

---

## Shadows & Depth

```css
:root {
  --shadow-sm:  0 1px 2px rgba(44, 42, 40, 0.05);
  --shadow-md:  0 4px 12px rgba(44, 42, 40, 0.08);
  --shadow-lg:  0 8px 24px rgba(44, 42, 40, 0.1);
  --shadow-xl:  0 16px 48px rgba(44, 42, 40, 0.12);
}
```

Use warm-tinted RGBA (44, 42, 40) — never pure black shadows.

---

## Animations & Transitions

```css
:root {
  --ease-out:    cubic-bezier(0.16, 1, 0.3, 1);
  --ease-in-out: cubic-bezier(0.65, 0, 0.35, 1);
  --duration-fast:   150ms;
  --duration-normal: 300ms;
  --duration-slow:   500ms;
}
```

**Side panel slide-in:**
```css
.side-panel {
  transform: translateX(100%);
  transition: transform var(--duration-normal) var(--ease-out);
}
.side-panel.open {
  transform: translateX(0);
}
```

**Node hover glow (in Cytoscape):**
```javascript
{
  selector: 'node:active',
  style: {
    'overlay-opacity': 0.1,
    'overlay-color': '#2A7B9B'
  }
}
```

---

## Graph & Panel Layout

The page uses a two-zone layout: the graph area fills most of the screen, and the side panel slides in from the right when a node is clicked.

```css
/* Full-page layout */
body {
  margin: 0;
  font-family: var(--font-body);
  background: var(--color-bg);
  color: var(--color-text);
  overflow: hidden;           /* graph is full viewport */
  height: 100vh;
  height: 100dvh;
}

/* Summary header — fixed at top */
.summary-header {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  height: 60px;
  background: var(--color-surface);
  border-bottom: 1px solid var(--color-border);
  display: flex;
  align-items: center;
  padding: 0 var(--space-6);
  z-index: 50;
  box-shadow: var(--shadow-sm);
}

/* Graph container */
.graph-container {
  position: fixed;
  top: 60px;                  /* below summary header */
  left: 0;
  right: 0;
  bottom: 0;
  transition: right var(--duration-normal) var(--ease-out);
}
.graph-container.panel-open {
  right: 420px;               /* make room for side panel */
}

/* Cytoscape canvas fills graph container */
#cy {
  width: 100%;
  height: 100%;
}

/* Side panel — slides from right */
/* Default width is 420px; the resizer JS overrides panel.style.width dynamically.
   graph-container.style.right is kept in sync by openSidePanel() and the resizer. */
.side-panel {
  position: fixed;
  top: 60px;
  right: 0;
  bottom: 0;
  width: 420px;
  background: var(--color-bg-warm);
  border-left: 1px solid var(--color-border);
  transform: translateX(100%);
  transition: transform var(--duration-normal) var(--ease-out);
  z-index: 100;
  overflow-y: auto;
  box-shadow: var(--shadow-lg);
}
.side-panel.open {
  transform: translateX(0);
}
.side-panel-content {
  padding: var(--space-6);
  position: relative; /* needed for panel-resizer absolute positioning */
}

/* Node legend — positioned in bottom-left of graph area */
.node-legend {
  position: fixed;
  bottom: var(--space-6);
  left: var(--space-6);
  background: var(--color-surface);
  border-radius: var(--radius-md);
  padding: var(--space-4) var(--space-5);
  box-shadow: var(--shadow-md);
  z-index: 40;
  display: flex;
  gap: var(--space-4);
  flex-wrap: wrap;
}
.legend-item {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  font-size: var(--text-xs);
  font-family: var(--font-mono);
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--color-text-secondary);
}
.legend-dot {
  width: 12px;
  height: 12px;
  border-radius: 50%;
}
```

---

## Responsive Breakpoints

```css
/* Tablet & below — panel stacks below */
@media (max-width: 900px) {
  .graph-container {
    bottom: 50%;              /* graph takes top half */
  }
  .graph-container.panel-open {
    right: 0;
    bottom: 50%;
  }
  .side-panel {
    top: auto;
    bottom: 0;
    left: 0;
    right: 0;
    width: 100%;
    height: 50%;
    transform: translateY(100%);
    border-left: none;
    border-top: 1px solid var(--color-border);
  }
  .side-panel.open {
    transform: translateY(0);
  }
  .node-legend {
    bottom: auto;
    top: 68px;
    left: var(--space-3);
    font-size: 10px;
  }
}

/* Mobile */
@media (max-width: 480px) {
  .summary-header {
    padding: 0 var(--space-3);
    height: 50px;
  }
  .graph-container { top: 50px; }
  .side-panel { top: auto; }
  .side-panel-content { padding: var(--space-4); }
}
```

---

## Scrollbar & Background

```css
/* Custom scrollbar (side panel) */
.side-panel::-webkit-scrollbar { width: 6px; }
.side-panel::-webkit-scrollbar-track { background: transparent; }
.side-panel::-webkit-scrollbar-thumb {
  background: var(--color-border);
  border-radius: var(--radius-full);
}

/* Subtle atmospheric background for graph area */
.graph-container {
  background: var(--color-bg);
  background-image: radial-gradient(
    ellipse at 20% 50%,
    rgba(42, 123, 155, 0.03) 0%,
    transparent 50%
  );
}
```

---

## Code Block Globals

All SQL code blocks must wrap text and never show a horizontal scrollbar.

```css
pre, code {
  white-space: pre-wrap;       /* wrap long lines */
  word-break: break-word;      /* break mid-word if needed */
  overflow-x: hidden;          /* no horizontal scrollbar */
}
pre::-webkit-scrollbar {
  display: none;
}
```

SQL snippets must be **exact copies** from the original query — never modified or trimmed. Show the full CTE body for each node.
