-- dialect: postgres
-- Test 16: Stored procedure with IF EXISTS, multiple write steps, and a cross-statement dependency.

CREATE PROCEDURE analytics.refresh_customer_summary(p_run_date DATE)
LANGUAGE plpgsql
AS $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM staging.orders
    WHERE order_date::date = p_run_date
      AND load_status = 'ready'
  ) THEN
    DELETE FROM analytics.customer_summary
    WHERE summary_date = p_run_date;

    INSERT INTO analytics.customer_summary (
      summary_date,
      customer_id,
      gross_revenue,
      paid_order_count
    )
    WITH paid_orders AS (
      SELECT
        order_id,
        customer_id,
        order_total
      FROM staging.orders
      WHERE order_date::date = p_run_date
        AND order_status = 'paid'
    )
    SELECT
      p_run_date AS summary_date,
      customer_id,
      SUM(order_total) AS gross_revenue,
      COUNT(order_id) AS paid_order_count
    FROM paid_orders
    GROUP BY customer_id;

    INSERT INTO analytics.customer_summary_audit (
      summary_date,
      row_count,
      recorded_at
    )
    SELECT
      p_run_date,
      COUNT(*),
      CURRENT_TIMESTAMP
    FROM analytics.customer_summary
    WHERE summary_date = p_run_date;
  END IF;
END;
$$;
