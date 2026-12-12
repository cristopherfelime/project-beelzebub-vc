{{
  config(
    materialized='incremental',
    unique_key='order_id',
    incremental_strategy='merge',
    on_schema_change='fail'
  )
}}

-- Starter incremental mart model: add a 24-hour incremental lookback window
-- and a monotonic version guard rejecting stale incoming versions.
select
    order_id,
    version,
    merchant_id,
    user_id,
    status,
    amount_cents,
    fee_cents,
    payment_method,
    created_at,
    updated_at
from {{ ref('stg_orders') }}
