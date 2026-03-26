-- dialect: generic
-- Test 17: Invalid and truncated SQL for graceful-degradation behavior.

WITH latest_orders AS (
  SELECT
    customer_id,
    MAX(order_date) AS latest_order_date
  FROM sales.orders
  GROUP BY customer_id
),
customer_activity AS (
  SELECT
    c.customer_id,
    c.customer_name,
    lo.latest_order_date
  FROM analytics.customers c
  LEFT JOIN latest_orders lo
    ON c.customer_id = lo.customer_id
  WHERE c.is_active = TRUE
)
SELECT
  customer_id,
  customer_name,
  latest_order_date,
FROM customer_activity
LEFT JOIN
