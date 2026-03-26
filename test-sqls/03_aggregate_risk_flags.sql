-- dialect: postgres
-- Test 03: Aggregate query that should surface DISTINCT, NULL propagation, and join-risk discussion.

WITH paid_orders AS (
  SELECT
    order_id,
    customer_id
  FROM staging.orders
  WHERE order_status = 'paid'
),
customer_item_rollup AS (
  SELECT
    po.customer_id,
    oi.product_id,
    oi.quantity,
    oi.quantity * oi.unit_price AS line_revenue
  FROM paid_orders po
  JOIN staging.order_items oi
    ON po.order_id = oi.order_id
),
customer_spend AS (
  SELECT
    c.customer_id,
    c.customer_name,
    SUM(cir.line_revenue) AS gross_revenue,
    SUM(p.standard_cost * cir.quantity) AS estimated_cost
  FROM analytics.customers c
  LEFT JOIN customer_item_rollup cir
    ON c.customer_id = cir.customer_id
  LEFT JOIN analytics.products p
    ON cir.product_id = p.product_id
  GROUP BY c.customer_id, c.customer_name
)
SELECT DISTINCT
  customer_id,
  customer_name,
  gross_revenue,
  estimated_cost,
  gross_revenue - estimated_cost AS estimated_margin
FROM customer_spend;
