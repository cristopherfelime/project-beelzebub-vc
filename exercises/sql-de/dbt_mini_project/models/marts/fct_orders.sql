{{
  config(
    materialized='incremental',
    unique_key='order_id',
    incremental_strategy='merge',
    on_schema_change='fail'
  )
}}

with incoming as (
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
    {% if is_incremental() %}
    where updated_at >= (
        select coalesce(max(updated_at) - interval '24 hours', timestamp '1970-01-01 00:00:00')
        from {{ this }}
    )
    {% endif %}
)
select
    i.order_id,
    i.version,
    i.merchant_id,
    i.user_id,
    i.status,
    i.amount_cents,
    i.fee_cents,
    i.payment_method,
    i.created_at,
    i.updated_at
from incoming i
{% if is_incremental() %}
left join {{ this }} existing
  on existing.order_id = i.order_id
where existing.order_id is null
   or i.version > existing.version
{% endif %}
