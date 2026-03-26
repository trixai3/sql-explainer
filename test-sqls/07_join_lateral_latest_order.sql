-- dialect: postgres
-- Test 07: JOIN LATERAL should create a pseudo-node plus an outer correlated dependency edge.

SELECT
  c.customer_id,
  c.customer_name,
  latest_order.order_id,
  latest_order.order_date,
  latest_order.order_total
FROM analytics.customers c
LEFT JOIN LATERAL (
  SELECT
    o.order_id,
    o.order_date,
    o.order_total
  FROM sales.orders o
  WHERE o.customer_id = c.customer_id
  ORDER BY o.order_date DESC
  LIMIT 1
) latest_order
  ON TRUE
WHERE c.is_active = TRUE;
