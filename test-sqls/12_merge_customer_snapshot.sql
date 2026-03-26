-- dialect: snowflake
-- Test 12: MERGE should preserve target-table semantics and render individual branch actions.

MERGE INTO analytics.customer_snapshot AS target
USING (
  SELECT
    customer_id,
    customer_name,
    customer_tier,
    updated_at
  FROM staging.customer_snapshot_delta
) AS src
ON target.customer_id = src.customer_id
WHEN MATCHED AND src.updated_at > target.updated_at THEN
  UPDATE SET
    customer_name = src.customer_name,
    customer_tier = src.customer_tier,
    updated_at = src.updated_at
WHEN MATCHED AND src.customer_tier = 'inactive' THEN
  DELETE
WHEN NOT MATCHED THEN
  INSERT (customer_id, customer_name, customer_tier, updated_at)
  VALUES (src.customer_id, src.customer_name, src.customer_tier, src.updated_at);
