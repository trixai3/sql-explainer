-- dialect: snowflake
-- Test 10: PIVOT query should preserve reshape semantics and explicit-category risk flags.

SELECT *
FROM (
  SELECT
    order_month,
    sales_channel,
    net_revenue
  FROM finance.monthly_channel_revenue
) src
PIVOT (
  SUM(net_revenue)
  FOR sales_channel IN ('web' AS web, 'store' AS store, 'partner' AS partner)
) p
ORDER BY order_month;
