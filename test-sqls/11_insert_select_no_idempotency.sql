-- dialect: postgres
-- Test 11: INSERT ... SELECT should terminate at a target table and flag missing idempotency protection.

INSERT INTO analytics.customer_daily_spend (
  spend_date,
  customer_id,
  gross_revenue
)
WITH daily_orders AS (
  SELECT
    order_date::date AS spend_date,
    customer_id,
    SUM(order_total) AS gross_revenue
  FROM staging.orders
  WHERE order_status = 'paid'
    AND order_date::date = CURRENT_DATE - INTERVAL '1 day'
  GROUP BY order_date::date, customer_id
)
SELECT
  spend_date,
  customer_id,
  gross_revenue
FROM daily_orders;
