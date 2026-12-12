{{
    config(
        materialized='incremental',
        unique_key='order_id',
        incremental_strategy='delete+insert'
    )
}}

select
    order_id,
    customer_id,
    order_date,
    status,
    amount_cents,
    updated_at
from {{ ref('stg_orders') }}
{% if is_incremental() %}
where updated_at >= (
    select coalesce(max(updated_at) - interval '3 days', timestamp '2000-01-01 00:00:00')
    from {{ this }}
)
{% endif %}
