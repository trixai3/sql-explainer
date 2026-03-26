-- dialect: postgres
-- Test 05: Correlated EXISTS filter should become a dashed filter-dependency edge.

SELECT
  c.customer_id,
  c.customer_name,
  c.region
FROM analytics.customers c
WHERE EXISTS (
  SELECT 1
  FROM risk.account_flags f
  WHERE f.customer_id = c.customer_id
    AND f.flag_status = 'open'
)
ORDER BY c.customer_id;
