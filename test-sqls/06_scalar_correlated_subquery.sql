-- dialect: postgres
-- Test 06: Scalar correlated subquery in SELECT should create a dashed correlated edge and lineage entry.

SELECT
  c.customer_id,
  c.customer_name,
  (
    SELECT COUNT(*)
    FROM sales.orders o
    WHERE o.customer_id = c.customer_id
      AND o.order_status = 'paid'
  ) AS paid_order_count
FROM analytics.customers c
WHERE c.is_active = TRUE;
