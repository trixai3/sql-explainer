# SQL Explainer — Test Cases

Test queries ordered by complexity. Each test targets specific skill capabilities.

---

## Test 1: Basic CTE Chain (Warm-Up)

**Tests:** Simple linear DAG, 3 node types (source → filter → final), basic annotation.

```sql
WITH active_users AS (
  SELECT
    user_id,
    email,
    created_at
  FROM users
  WHERE status = 'active'
    AND last_login >= CURRENT_DATE - INTERVAL '30 days'
)
SELECT
  user_id,
  email,
  created_at
FROM active_users
ORDER BY created_at DESC
LIMIT 100
```

**Expected nodes:** 2 (users → active_users → final)
**Expected types:** source_table, filter_cte, final_output
**Expected risks:** None

---

## Test 2: Multi-Source Join with Aggregation

**Tests:** Multiple source tables, JOIN strategy annotation, aggregate CTE, fan-out risk detection.

```sql
WITH order_details AS (
  SELECT
    o.order_id,
    o.customer_id,
    o.order_date,
    oi.product_id,
    oi.quantity,
    oi.unit_price,
    oi.quantity * oi.unit_price AS line_total
  FROM orders o
  INNER JOIN order_items oi ON o.order_id = oi.order_id
  WHERE o.order_date >= '2025-01-01'
),
customer_spend AS (
  SELECT
    customer_id,
    COUNT(DISTINCT order_id) AS order_count,
    SUM(line_total) AS total_spend,
    AVG(line_total) AS avg_item_value
  FROM order_details
  GROUP BY customer_id
)
SELECT
  cs.customer_id,
  c.name,
  c.email,
  cs.order_count,
  cs.total_spend,
  cs.avg_item_value
FROM customer_spend cs
LEFT JOIN customers c ON cs.customer_id = c.id
ORDER BY cs.total_spend DESC
```

**Expected nodes:** 5 (orders, order_items, customers → order_details → customer_spend → final)
**Expected types:** 3× source_table, transform_cte, aggregate_cte, final_output
**Expected risks:**
- ⚠ LEFT JOIN on customers — NULLable `name`/`email` if customer missing
- ⚠ Fan-out: `orders × order_items` JOIN multiplies rows before aggregation

---

## Test 3: Window Functions + Ranking

**Tests:** Window function annotation, transform CTE classification, RANK/ROW_NUMBER detection.

```sql
WITH monthly_revenue AS (
  SELECT
    product_id,
    DATE_TRUNC('month', sale_date) AS sale_month,
    SUM(amount) AS revenue
  FROM sales
  GROUP BY product_id, DATE_TRUNC('month', sale_date)
),
ranked_products AS (
  SELECT
    product_id,
    sale_month,
    revenue,
    RANK() OVER (PARTITION BY sale_month ORDER BY revenue DESC) AS revenue_rank,
    LAG(revenue) OVER (PARTITION BY product_id ORDER BY sale_month) AS prev_month_revenue
  FROM monthly_revenue
),
top_products AS (
  SELECT
    rp.product_id,
    p.product_name,
    rp.sale_month,
    rp.revenue,
    rp.revenue_rank,
    rp.prev_month_revenue,
    CASE
      WHEN rp.prev_month_revenue IS NULL THEN NULL
      WHEN rp.prev_month_revenue = 0 THEN NULL
      ELSE ROUND((rp.revenue - rp.prev_month_revenue) / rp.prev_month_revenue * 100, 1)
    END AS mom_growth_pct
  FROM ranked_products rp
  INNER JOIN products p ON rp.product_id = p.id
  WHERE rp.revenue_rank <= 10
)
SELECT * FROM top_products
ORDER BY sale_month DESC, revenue_rank ASC
```

**Expected nodes:** 5 (sales, products → monthly_revenue → ranked_products → top_products → final)
**Expected types:** 2× source_table, aggregate_cte, transform_cte (window), transform_cte (CASE), final_output
**Expected risks:**
- ⚠ NULL propagation: `prev_month_revenue` is NULL for first month, flows into division
- ⚠ Division by zero guarded by CASE but `mom_growth_pct` will be NULL — downstream consumers need to handle

---

## Test 4: UNION ALL Branches

**Tests:** Branching DAG (not linear), UNION ALL annotation, multiple source paths merging.

```sql
WITH web_events AS (
  SELECT
    user_id,
    event_name,
    event_timestamp,
    'web' AS source
  FROM web_analytics.events
  WHERE event_timestamp >= CURRENT_DATE - INTERVAL '7 days'
),
mobile_events AS (
  SELECT
    user_id,
    event_type AS event_name,
    created_at AS event_timestamp,
    'mobile' AS source
  FROM mobile_app.events
  WHERE created_at >= CURRENT_DATE - INTERVAL '7 days'
),
all_events AS (
  SELECT * FROM web_events
  UNION ALL
  SELECT * FROM mobile_events
),
user_activity AS (
  SELECT
    user_id,
    source,
    COUNT(*) AS event_count,
    MIN(event_timestamp) AS first_event,
    MAX(event_timestamp) AS last_event
  FROM all_events
  GROUP BY user_id, source
)
SELECT
  ua.user_id,
  u.email,
  ua.source,
  ua.event_count,
  ua.first_event,
  ua.last_event
FROM user_activity ua
LEFT JOIN users u ON ua.user_id = u.id
ORDER BY ua.event_count DESC
```

**Expected nodes:** 7 (web_analytics.events, mobile_app.events, users → web_events, mobile_events → all_events → user_activity → final)
**Expected types:** 3× source_table, 2× filter_cte, transform_cte (UNION), aggregate_cte, final_output
**Expected DAG shape:** Diamond/merge pattern (two branches converge at `all_events`)
**Expected risks:**
- ⚠ Column name mismatch risk: `event_type` aliased as `event_name`, `created_at` as `event_timestamp` — schema drift could silently break UNION

---

## Test 5: Recursive CTE

**Tests:** Recursive CTE handling, self-loop edge, base case vs recursive case annotation.

```sql
WITH RECURSIVE org_tree AS (
  -- Base case: top-level managers
  SELECT
    employee_id,
    name,
    manager_id,
    title,
    1 AS depth,
    CAST(name AS VARCHAR(1000)) AS path
  FROM employees
  WHERE manager_id IS NULL

  UNION ALL

  -- Recursive case: employees under managers
  SELECT
    e.employee_id,
    e.name,
    e.manager_id,
    e.title,
    ot.depth + 1,
    ot.path || ' > ' || e.name
  FROM employees e
  INNER JOIN org_tree ot ON e.manager_id = ot.employee_id
)
SELECT
  employee_id,
  name,
  title,
  depth,
  path
FROM org_tree
ORDER BY path
```

**Expected nodes:** 3 (employees → org_tree [recursive] → final)
**Expected types:** source_table, transform_cte (recursive badge), final_output
**Expected risks:**
- ⚠ No depth limit — infinite loop if circular manager references exist
- ⚠ VARCHAR(1000) path truncation on deep hierarchies

---

## Test 6: BigQuery Dialect

**Tests:** BigQuery-specific syntax: backtick tables, UNNEST, STRUCT, ARRAY_AGG, DATE functions.

```sql
WITH raw_events AS (
  SELECT
    user_id,
    event_name,
    event_timestamp,
    event_params
  FROM `my-project.analytics_dataset.events_*`
  WHERE _TABLE_SUFFIX BETWEEN
    FORMAT_DATE('%Y%m%d', DATE_SUB(CURRENT_DATE(), INTERVAL 30 DAY))
    AND FORMAT_DATE('%Y%m%d', CURRENT_DATE())
),
parsed_events AS (
  SELECT
    user_id,
    event_name,
    event_timestamp,
    (SELECT value.string_value FROM UNNEST(event_params) WHERE key = 'page_title') AS page_title,
    (SELECT value.int_value FROM UNNEST(event_params) WHERE key = 'engagement_time_msec') AS engagement_ms
  FROM raw_events
),
user_sessions AS (
  SELECT
    user_id,
    DATE(event_timestamp) AS session_date,
    COUNT(*) AS event_count,
    SUM(COALESCE(engagement_ms, 0)) / 1000 AS total_engagement_sec,
    ARRAY_AGG(DISTINCT page_title IGNORE NULLS ORDER BY event_timestamp) AS pages_visited
  FROM parsed_events
  GROUP BY user_id, DATE(event_timestamp)
)
SELECT
  user_id,
  session_date,
  event_count,
  total_engagement_sec,
  ARRAY_LENGTH(pages_visited) AS unique_pages,
  pages_visited
FROM user_sessions
WHERE total_engagement_sec > 10
ORDER BY session_date DESC, total_engagement_sec DESC
```

**Expected nodes:** 4 (events_* → raw_events → parsed_events → user_sessions → final)
**Expected types:** source_table, filter_cte, transform_cte (UNNEST), aggregate_cte, final_output
**Expected risks:**
- ⚠ Wildcard table `events_*` — query cost depends on date range
- ⚠ UNNEST subquery returns NULL if key not found — handled by naming but not by COALESCE
- ⚠ `engagement_ms` could be NULL — COALESCE(engagement_ms, 0) mitigates but masks missing data

---

## Test 7: Complex Production Query (Stress Test)

**Tests:** 7+ CTEs, deep DAG, multiple node types, many risk flags, real-world complexity.

```sql
WITH
-- Layer 1: Source filters
active_subscriptions AS (
  SELECT
    subscription_id,
    customer_id,
    plan_id,
    start_date,
    end_date,
    mrr_cents
  FROM subscriptions
  WHERE status = 'active'
    AND start_date <= CURRENT_DATE
    AND (end_date IS NULL OR end_date > CURRENT_DATE)
),
recent_invoices AS (
  SELECT
    invoice_id,
    subscription_id,
    customer_id,
    amount_cents,
    currency,
    paid_at,
    due_date
  FROM invoices
  WHERE paid_at >= DATE_TRUNC('quarter', CURRENT_DATE)
),
support_tickets AS (
  SELECT
    ticket_id,
    customer_id,
    priority,
    status AS ticket_status,
    created_at,
    resolved_at
  FROM helpdesk.tickets
  WHERE created_at >= CURRENT_DATE - INTERVAL '90 days'
),

-- Layer 2: Aggregations
customer_revenue AS (
  SELECT
    customer_id,
    SUM(amount_cents) / 100.0 AS quarterly_revenue,
    COUNT(*) AS invoice_count,
    MAX(paid_at) AS last_payment_date
  FROM recent_invoices
  GROUP BY customer_id
),
customer_support AS (
  SELECT
    customer_id,
    COUNT(*) AS ticket_count,
    COUNT(*) FILTER (WHERE priority = 'high') AS high_priority_tickets,
    AVG(EXTRACT(EPOCH FROM (COALESCE(resolved_at, NOW()) - created_at)) / 3600) AS avg_resolution_hours
  FROM support_tickets
  GROUP BY customer_id
),

-- Layer 3: Enrichment
customer_health AS (
  SELECT
    a.customer_id,
    a.plan_id,
    a.mrr_cents / 100.0 AS mrr,
    COALESCE(cr.quarterly_revenue, 0) AS quarterly_revenue,
    COALESCE(cr.invoice_count, 0) AS invoice_count,
    cr.last_payment_date,
    COALESCE(cs.ticket_count, 0) AS ticket_count,
    COALESCE(cs.high_priority_tickets, 0) AS high_priority_tickets,
    COALESCE(cs.avg_resolution_hours, 0) AS avg_resolution_hours,
    CASE
      WHEN cs.high_priority_tickets >= 3 THEN 'critical'
      WHEN cs.ticket_count >= 5 OR cs.avg_resolution_hours > 48 THEN 'at_risk'
      WHEN cs.ticket_count >= 2 THEN 'watch'
      ELSE 'healthy'
    END AS health_status
  FROM active_subscriptions a
  LEFT JOIN customer_revenue cr ON a.customer_id = cr.customer_id
  LEFT JOIN customer_support cs ON a.customer_id = cs.customer_id
),

-- Layer 4: Final ranking
ranked_customers AS (
  SELECT
    ch.*,
    c.company_name,
    c.account_manager,
    p.plan_name,
    ROW_NUMBER() OVER (PARTITION BY ch.health_status ORDER BY ch.mrr DESC) AS rank_in_segment
  FROM customer_health ch
  INNER JOIN customers c ON ch.customer_id = c.id
  INNER JOIN plans p ON ch.plan_id = p.id
)

SELECT
  company_name,
  account_manager,
  plan_name,
  mrr,
  quarterly_revenue,
  health_status,
  ticket_count,
  high_priority_tickets,
  avg_resolution_hours,
  rank_in_segment
FROM ranked_customers
WHERE rank_in_segment <= 20
ORDER BY
  CASE health_status
    WHEN 'critical' THEN 1
    WHEN 'at_risk' THEN 2
    WHEN 'watch' THEN 3
    WHEN 'healthy' THEN 4
  END,
  mrr DESC
```

**Expected nodes:** 10 (subscriptions, invoices, helpdesk.tickets, customers, plans → active_subscriptions, recent_invoices, support_tickets → customer_revenue, customer_support → customer_health → ranked_customers → final)
**Expected DAG shape:** Wide fan-in — 3 sources filter independently, then aggregate, then merge at `customer_health`
**Expected types:** 5× source_table, 3× filter_cte, 2× aggregate_cte, 1× transform_cte, 1× transform_cte (window), final_output
**Expected risks:**
- ⚠ LEFT JOIN on customer_revenue and customer_support — customers with no invoices/tickets get COALESCE'd to 0 (handled, but worth flagging)
- ⚠ `FILTER (WHERE ...)` is PostgreSQL-specific — won't run on BigQuery/MySQL
- ⚠ `EXTRACT(EPOCH FROM ...)` is Postgres-specific
- ⚠ `end_date IS NULL OR end_date > CURRENT_DATE` — NULL-inclusive logic, correct but subtle

---

## Validation Checklist

For each test case, verify the generated HTML has:

- [ ] **Correct node count** — matches expected
- [ ] **Correct edge count** — every CTE reference creates an edge
- [ ] **Node type colors** — match the 5-color scheme (blue/green/yellow/orange/purple)
- [ ] **Side panel opens** — clicking any node shows annotation
- [ ] **SQL is unmodified** — side panel shows exact SQL from the query
- [ ] **Business meaning** — each node has a plain-English purpose
- [ ] **Columns in/out** — listed as chips in the side panel
- [ ] **Risk flags** — expected risks are detected and shown as badges
- [ ] **Legend visible** — bottom-left legend shows all 5 node types
- [ ] **Summary header** — shows node count, edge count, risk count
- [ ] **Layout controls** — LR/TB toggle works, fit-to-view works
- [ ] **Escape closes panel** — keyboard navigation works
- [ ] **Graph pans/zooms** — Cytoscape interactions are smooth
- [ ] **SQL syntax highlighting** — keywords, functions, strings are colored
- [ ] **Responsive** — panel stacks below on narrow viewports
