-- dialect: postgres
-- Test 14: CREATE TABLE AS should keep read-side lineage and end at a target table node.

CREATE TABLE analytics.monthly_customer_revenue AS
WITH month_orders AS (
  SELECT
    DATE_TRUNC('month', order_date) AS revenue_month,
    customer_id,
    order_total
  FROM sales.orders
  WHERE order_status = 'paid'
),
monthly_rollup AS (
  SELECT
    revenue_month,
    customer_id,
    SUM(order_total) AS gross_revenue
  FROM month_orders
  GROUP BY revenue_month, customer_id
)
SELECT
  revenue_month,
  customer_id,
  gross_revenue
FROM monthly_rollup;
