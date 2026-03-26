-- dialect: postgres
-- Test 13: UPDATE ... FROM should terminate at the write target and invite broad-write risk analysis.

UPDATE analytics.customer_credit_limits AS target
SET
  credit_limit = src.default_credit_limit,
  updated_at = CURRENT_TIMESTAMP
FROM finance.region_credit_policy AS src
WHERE target.region = src.region;
