-- GoogleSQL. Set the destination dataset as the default dataset in BigQuery.
-- Each load appends one complete historical snapshot. Retries cannot multiply totals.
WITH latest AS (
  SELECT DISTINCT *
  FROM venueverse_daily_snapshots
  QUALIFY snapshot_at = MAX(snapshot_at) OVER ()
)
SELECT DATE_TRUNC(sale_day, WEEK(MONDAY)) AS week_start, city, event_id, currency,
       SUM(paid_count) AS payments, SUM(refund_count) AS refunds,
       SUM(CAST(gross_paise AS NUMERIC)) / 100 AS gross_inr,
       SUM(CAST(refund_paise AS NUMERIC)) / 100 AS refunded_inr,
       SUM(CAST(net_paise AS NUMERIC)) / 100 AS net_inr
FROM latest
GROUP BY week_start,city,event_id,currency
ORDER BY week_start DESC,net_inr DESC;
