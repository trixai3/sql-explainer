-- dialect: postgres
-- Test 04: FROM subquery with a weak alias that should become a pseudo-node with a better display name.

SELECT
  c.customer_id,
  c.customer_name,
  a.latest_paid_order_date
FROM analytics.customers c
LEFT JOIN (
  SELECT
    customer_id,
    MAX(order_date) AS latest_paid_order_date
  FROM sales.orders
  WHERE order_status = 'paid'
  GROUP BY customer_id
) a
  ON c.customer_id = a.customer_id
WHERE c.is_active = TRUE;
