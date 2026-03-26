-- dialect: postgres
-- Test 15: Schema-only DDL should still produce a target-table node even without read-side lineage.

CREATE TABLE analytics.customer_risk_snapshots (
  snapshot_date DATE NOT NULL,
  customer_id BIGINT NOT NULL,
  risk_score NUMERIC(10, 2),
  risk_band TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (snapshot_date, customer_id)
);
