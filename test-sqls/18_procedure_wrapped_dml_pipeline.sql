-- dialect: snowflake
-- Test 18: Complex DML process wrapped in stored procedure syntax.
-- Expected coverage: procedure parsing, IF guard, transaction boundary,
-- temp staging table, INSERT/DELETE/MERGE/UPDATE, cross-statement dependency,
-- read/write coupling, audit logging, and exception handling.

CREATE OR REPLACE PROCEDURE analytics.refresh_customer_value_snapshot(run_date DATE)
RETURNS VARCHAR
LANGUAGE SQL
AS
$$
DECLARE
  staged_row_count NUMBER DEFAULT 0;
  merged_row_count NUMBER DEFAULT 0;
BEGIN
  IF (
    EXISTS (
      SELECT 1
      FROM staging.order_batches b
      WHERE b.batch_date = :run_date
        AND b.load_status = 'READY'
    )
  ) THEN
    BEGIN TRANSACTION;

    CREATE OR REPLACE TEMP TABLE customer_value_rollup AS
    WITH eligible_orders AS (
      SELECT
        o.order_id,
        o.customer_id,
        o.order_date,
        o.order_total,
        o.sales_channel
      FROM sales.orders o
      WHERE o.order_status = 'paid'
        AND o.order_date >= DATEADD('day', -90, :run_date)
        AND o.order_date < DATEADD('day', 1, :run_date)
    ),
    item_metrics AS (
      SELECT
        oi.order_id,
        SUM(oi.quantity) AS item_quantity,
        SUM(oi.quantity * oi.unit_price) AS line_revenue
      FROM sales.order_items oi
      GROUP BY oi.order_id
    ),
    payment_metrics AS (
      SELECT
        p.order_id,
        SUM(CASE WHEN p.payment_type = 'refund' THEN p.amount ELSE 0 END) AS refund_amount,
        MAX(CASE WHEN p.payment_status = 'chargeback' THEN 1 ELSE 0 END) AS has_chargeback
      FROM finance.payments p
      GROUP BY p.order_id
    ),
    customer_rollup AS (
      SELECT
        eo.customer_id,
        MIN(eo.order_date) AS first_order_date,
        MAX(eo.order_date) AS last_order_date,
        COUNT(DISTINCT eo.order_id) AS paid_orders_90d,
        SUM(eo.order_total) AS gross_revenue_90d,
        SUM(COALESCE(im.item_quantity, 0)) AS item_quantity_90d,
        SUM(COALESCE(pm.refund_amount, 0)) AS refund_amount_90d,
        MAX(COALESCE(pm.has_chargeback, 0)) AS has_chargeback,
        COUNT(DISTINCT eo.sales_channel) AS active_channel_count
      FROM eligible_orders eo
      LEFT JOIN item_metrics im
        ON eo.order_id = im.order_id
      LEFT JOIN payment_metrics pm
        ON eo.order_id = pm.order_id
      GROUP BY eo.customer_id
    )
    SELECT
      :run_date AS snapshot_date,
      cr.customer_id,
      c.customer_tier,
      cr.first_order_date,
      cr.last_order_date,
      cr.paid_orders_90d,
      cr.gross_revenue_90d,
      cr.item_quantity_90d,
      cr.refund_amount_90d,
      cr.has_chargeback,
      cr.active_channel_count,
      CASE
        WHEN cr.has_chargeback = 1 THEN 'review'
        WHEN cr.gross_revenue_90d >= 5000 THEN 'platinum'
        WHEN cr.gross_revenue_90d >= 1000 THEN 'gold'
        WHEN cr.gross_revenue_90d > 0 THEN 'active'
        ELSE 'inactive'
      END AS loyalty_segment,
      MD5(
        TO_VARCHAR(cr.customer_id) || '|' ||
        TO_VARCHAR(cr.paid_orders_90d) || '|' ||
        TO_VARCHAR(cr.gross_revenue_90d) || '|' ||
        TO_VARCHAR(cr.refund_amount_90d) || '|' ||
        TO_VARCHAR(cr.has_chargeback)
      ) AS record_hash
    FROM customer_rollup cr
    JOIN analytics.customers c
      ON cr.customer_id = c.customer_id;

    DELETE FROM analytics.customer_value_snapshot_stage
    WHERE snapshot_date = :run_date;

    INSERT INTO analytics.customer_value_snapshot_stage (
      snapshot_date,
      customer_id,
      customer_tier,
      first_order_date,
      last_order_date,
      paid_orders_90d,
      gross_revenue_90d,
      item_quantity_90d,
      refund_amount_90d,
      has_chargeback,
      active_channel_count,
      loyalty_segment,
      record_hash,
      created_at
    )
    SELECT
      snapshot_date,
      customer_id,
      customer_tier,
      first_order_date,
      last_order_date,
      paid_orders_90d,
      gross_revenue_90d,
      item_quantity_90d,
      refund_amount_90d,
      has_chargeback,
      active_channel_count,
      loyalty_segment,
      record_hash,
      CURRENT_TIMESTAMP()
    FROM customer_value_rollup;

    SELECT COUNT(*)
    INTO :staged_row_count
    FROM analytics.customer_value_snapshot_stage
    WHERE snapshot_date = :run_date;

    MERGE INTO analytics.customer_value_snapshot AS tgt
    USING (
      SELECT
        snapshot_date,
        customer_id,
        customer_tier,
        first_order_date,
        last_order_date,
        paid_orders_90d,
        gross_revenue_90d,
        item_quantity_90d,
        refund_amount_90d,
        has_chargeback,
        active_channel_count,
        loyalty_segment,
        record_hash
      FROM analytics.customer_value_snapshot_stage
      WHERE snapshot_date = :run_date
    ) AS src
      ON tgt.snapshot_date = src.snapshot_date
     AND tgt.customer_id = src.customer_id
    WHEN MATCHED AND NVL(tgt.record_hash, '') <> src.record_hash THEN
      UPDATE SET
        customer_tier = src.customer_tier,
        first_order_date = src.first_order_date,
        last_order_date = src.last_order_date,
        paid_orders_90d = src.paid_orders_90d,
        gross_revenue_90d = src.gross_revenue_90d,
        item_quantity_90d = src.item_quantity_90d,
        refund_amount_90d = src.refund_amount_90d,
        has_chargeback = src.has_chargeback,
        active_channel_count = src.active_channel_count,
        loyalty_segment = src.loyalty_segment,
        record_hash = src.record_hash,
        updated_at = CURRENT_TIMESTAMP()
    WHEN NOT MATCHED THEN
      INSERT (
        snapshot_date,
        customer_id,
        customer_tier,
        first_order_date,
        last_order_date,
        paid_orders_90d,
        gross_revenue_90d,
        item_quantity_90d,
        refund_amount_90d,
        has_chargeback,
        active_channel_count,
        loyalty_segment,
        record_hash,
        created_at,
        updated_at
      )
      VALUES (
        src.snapshot_date,
        src.customer_id,
        src.customer_tier,
        src.first_order_date,
        src.last_order_date,
        src.paid_orders_90d,
        src.gross_revenue_90d,
        src.item_quantity_90d,
        src.refund_amount_90d,
        src.has_chargeback,
        src.active_channel_count,
        src.loyalty_segment,
        src.record_hash,
        CURRENT_TIMESTAMP(),
        CURRENT_TIMESTAMP()
      );

    UPDATE analytics.customer_value_snapshot AS tgt
    SET
      lifecycle_status = CASE
        WHEN tgt.gross_revenue_90d = 0 AND prev.gross_revenue_90d > 0 THEN 'churned'
        WHEN tgt.gross_revenue_90d >= prev.gross_revenue_90d THEN 'growing'
        ELSE 'contracting'
      END,
      updated_at = CURRENT_TIMESTAMP()
    FROM analytics.customer_value_snapshot AS prev
    WHERE tgt.snapshot_date = :run_date
      AND prev.snapshot_date = DATEADD('day', -30, :run_date)
      AND tgt.customer_id = prev.customer_id;

    SELECT COUNT(*)
    INTO :merged_row_count
    FROM analytics.customer_value_snapshot
    WHERE snapshot_date = :run_date;

    INSERT INTO ops.pipeline_audit (
      pipeline_name,
      run_date,
      status,
      staged_row_count,
      merged_row_count,
      notes,
      recorded_at
    )
    VALUES (
      'refresh_customer_value_snapshot',
      :run_date,
      'success',
      :staged_row_count,
      :merged_row_count,
      'Customer value snapshot refreshed from paid-order history',
      CURRENT_TIMESTAMP()
    );

    COMMIT;
    RETURN 'refresh_customer_value_snapshot completed';
  ELSE
    INSERT INTO ops.pipeline_audit (
      pipeline_name,
      run_date,
      status,
      staged_row_count,
      merged_row_count,
      notes,
      recorded_at
    )
    VALUES (
      'refresh_customer_value_snapshot',
      :run_date,
      'skipped',
      0,
      0,
      'Source batch missing or not ready',
      CURRENT_TIMESTAMP()
    );

    RETURN 'refresh_customer_value_snapshot skipped';
  END IF;

EXCEPTION
  WHEN OTHER THEN
    ROLLBACK;

    INSERT INTO ops.pipeline_audit (
      pipeline_name,
      run_date,
      status,
      staged_row_count,
      merged_row_count,
      notes,
      recorded_at
    )
    VALUES (
      'refresh_customer_value_snapshot',
      :run_date,
      'failed',
      :staged_row_count,
      :merged_row_count,
      'Procedure failed and transaction was rolled back',
      CURRENT_TIMESTAMP()
    );

    RETURN 'refresh_customer_value_snapshot failed';
END;
$$;
