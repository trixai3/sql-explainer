-- dialect: postgres
-- Test 01: Simple read-only SELECT below the full-HTML threshold.

SELECT
  customer_id,
  customer_name,
  signup_date
FROM analytics.customers
WHERE is_active = TRUE
ORDER BY signup_date DESC;
