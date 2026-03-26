-- dialect: postgres
-- Test 20: Complex read-only SQL for the explainer.
-- Expected coverage: WITH RECURSIVE, UNION ALL, EXISTS / NOT EXISTS filters,
-- scalar correlated subquery, weak-alias FROM subquery, window functions,
-- filtered aggregates, JOIN LATERAL, and a multi-CTE dependency graph.

WITH RECURSIVE account_tree AS (
  SELECT
    a.account_id,
    a.parent_account_id,
    a.region_id,
    a.account_name,
    0 AS account_depth
  FROM crm.accounts a
  WHERE a.parent_account_id IS NULL

  UNION ALL

  SELECT
    c.account_id,
    c.parent_account_id,
    c.region_id,
    c.account_name,
    at.account_depth + 1 AS account_depth
  FROM crm.accounts c
  JOIN account_tree at
    ON c.parent_account_id = at.account_id
),
eligible_orders AS (
  SELECT
    o.order_id,
    o.account_id,
    at.account_name,
    at.region_id,
    o.customer_id,
    o.order_date,
    o.order_status,
    o.order_total,
    o.sales_channel
  FROM sales.orders o
  JOIN account_tree at
    ON o.account_id = at.account_id
  WHERE o.order_status IN ('paid', 'partially_refunded')
    AND o.order_date >= CURRENT_DATE - INTERVAL '90 day'
    AND o.order_date < CURRENT_DATE + INTERVAL '1 day'
    AND EXISTS (
      SELECT 1
      FROM sales.order_items oi
      WHERE oi.order_id = o.order_id
        AND oi.product_category <> 'gift_card'
    )
    AND NOT EXISTS (
      SELECT 1
      FROM ops.order_reprocess_exclusions ex
      WHERE ex.order_id = o.order_id
    )
),
order_enriched AS (
  SELECT
    eo.account_id,
    eo.account_name,
    eo.region_id,
    eo.customer_id,
    eo.order_id,
    eo.order_date,
    eo.sales_channel,
    eo.order_total,
    CASE
      WHEN eo.order_status = 'partially_refunded' THEN eo.order_total * 0.5
      ELSE eo.order_total
    END AS net_order_revenue,
    (
      SELECT COUNT(*)
      FROM sales.returns r
      WHERE r.order_id = eo.order_id
        AND r.return_status <> 'cancelled'
    ) AS return_event_count,
    ROW_NUMBER() OVER (
      PARTITION BY eo.account_id
      ORDER BY eo.order_date DESC, eo.order_id DESC
    ) AS recent_order_rank
  FROM eligible_orders eo
),
engagement_events AS (
  SELECT
    t.account_id,
    t.created_at AS event_at,
    'support_ticket' AS event_type
  FROM support.tickets t
  WHERE t.created_at >= CURRENT_DATE - INTERVAL '30 day'

  UNION ALL

  SELECT
    e.account_id,
    e.occurred_at AS event_at,
    'marketing_click' AS event_type
  FROM marketing.email_events e
  WHERE e.event_type = 'click'
    AND e.occurred_at >= CURRENT_DATE - INTERVAL '30 day'
),
engagement_rollup AS (
  SELECT
    ee.account_id,
    COUNT(*) AS engagement_events_30d,
    MAX(ee.event_at) AS last_engagement_at
  FROM engagement_events ee
  GROUP BY ee.account_id
),
channel_mix AS (
  SELECT
    a.account_id,
    SUM(CASE WHEN a.sales_channel = 'web' THEN 1 ELSE 0 END) AS web_orders_5,
    SUM(CASE WHEN a.sales_channel = 'store' THEN 1 ELSE 0 END) AS store_orders_5,
    SUM(CASE WHEN a.sales_channel = 'partner' THEN 1 ELSE 0 END) AS partner_orders_5
  FROM (
    SELECT
      oe.account_id,
      oe.sales_channel
    FROM order_enriched oe
    WHERE oe.recent_order_rank <= 5
  ) a
  GROUP BY a.account_id
),
account_rollup AS (
  SELECT
    oe.account_id,
    MAX(oe.account_name) AS account_name,
    oe.region_id,
    COUNT(DISTINCT oe.order_id) AS paid_orders_90d,
    SUM(oe.net_order_revenue) AS net_revenue_90d,
    COUNT(*) FILTER (WHERE oe.return_event_count > 0) AS orders_with_returns_90d,
    SUM(oe.return_event_count) AS return_events_90d,
    MAX(oe.order_date) AS last_paid_order_at,
    MAX(oe.sales_channel) FILTER (WHERE oe.recent_order_rank = 1) AS primary_channel
  FROM order_enriched oe
  GROUP BY
    oe.account_id,
    oe.region_id
),
regional_ranked AS (
  SELECT
    ar.*,
    DENSE_RANK() OVER (
      PARTITION BY ar.region_id
      ORDER BY ar.net_revenue_90d DESC NULLS LAST
    ) AS regional_revenue_rank
  FROM account_rollup ar
),
final_scored AS (
  SELECT
    rr.account_id,
    rr.account_name,
    rr.region_id,
    rr.paid_orders_90d,
    rr.net_revenue_90d,
    rr.orders_with_returns_90d,
    rr.return_events_90d,
    rr.last_paid_order_at,
    rr.primary_channel,
    er.engagement_events_30d,
    er.last_engagement_at,
    cm.web_orders_5,
    cm.store_orders_5,
    cm.partner_orders_5,
    latest_ticket.ticket_status AS latest_ticket_status,
    latest_ticket.ticket_created_at,
    rr.regional_revenue_rank,
    CASE
      WHEN rr.net_revenue_90d >= 20000 THEN 'strategic'
      WHEN rr.net_revenue_90d >= 5000 THEN 'core'
      WHEN COALESCE(er.engagement_events_30d, 0) = 0 THEN 'silent'
      ELSE 'watch'
    END AS retention_segment,
    CASE
      WHEN latest_ticket.ticket_status IN ('open', 'escalated') THEN 85
      WHEN COALESCE(er.engagement_events_30d, 0) = 0 THEN 70
      WHEN rr.orders_with_returns_90d >= 3 THEN 60
      ELSE 25
    END AS at_risk_score
  FROM regional_ranked rr
  LEFT JOIN engagement_rollup er
    ON rr.account_id = er.account_id
  LEFT JOIN channel_mix cm
    ON rr.account_id = cm.account_id
  LEFT JOIN LATERAL (
    SELECT
      st.ticket_id,
      st.ticket_status,
      st.created_at AS ticket_created_at
    FROM support.tickets st
    WHERE st.account_id = rr.account_id
    ORDER BY st.created_at DESC, st.ticket_id DESC
    LIMIT 1
  ) latest_ticket
    ON TRUE
)
SELECT
  fs.account_id,
  fs.account_name,
  fs.region_id,
  fs.paid_orders_90d,
  fs.net_revenue_90d,
  fs.orders_with_returns_90d,
  fs.return_events_90d,
  fs.last_paid_order_at,
  fs.primary_channel,
  fs.engagement_events_30d,
  fs.last_engagement_at,
  fs.web_orders_5,
  fs.store_orders_5,
  fs.partner_orders_5,
  fs.latest_ticket_status,
  fs.ticket_created_at AS latest_ticket_created_at,
  fs.regional_revenue_rank,
  fs.retention_segment,
  fs.at_risk_score
FROM final_scored fs
WHERE fs.regional_revenue_rank <= 25
   OR fs.at_risk_score >= 70
ORDER BY
  fs.region_id,
  fs.regional_revenue_rank,
  fs.account_id;
