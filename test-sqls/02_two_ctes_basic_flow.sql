-- dialect: postgres
-- Test 02: Basic CTE dependency chain with one filter CTE and one transform CTE.

WITH recent_orders AS (
  SELECT
    order_id,
    customer_id,
    order_date,
    order_total
  FROM staging.orders
  WHERE order_date >= CURRENT_DATE - INTERVAL '30 days'
),
customer_order_totals AS (
  SELECT
    c.customer_id,
    c.customer_name,
    ro.order_id,
    ro.order_date,
    ro.order_total
  FROM analytics.customers c
  JOIN recent_orders ro
    ON c.customer_id = ro.customer_id
)
SELECT
  customer_id,
  customer_name,
  order_id,
  order_date,
  order_total
FROM customer_order_totals
ORDER BY order_date DESC;
