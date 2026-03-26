-- dialect: postgres
-- Test 08: UNION ALL CTE with two branches that should be described separately.

WITH domestic_orders AS (
  SELECT
    order_id,
    customer_id,
    order_total,
    'domestic' AS order_region
  FROM sales.orders
  WHERE shipping_country = 'US'
),
international_orders AS (
  SELECT
    order_id,
    customer_id,
    order_total,
    'international' AS order_region
  FROM sales.orders
  WHERE shipping_country <> 'US'
),
unified_orders AS (
  SELECT
    order_id,
    customer_id,
    order_total,
    order_region
  FROM domestic_orders
  UNION ALL
  SELECT
    order_id,
    customer_id,
    order_total,
    order_region
  FROM international_orders
)
SELECT
  order_id,
  customer_id,
  order_total,
  order_region
FROM unified_orders;
