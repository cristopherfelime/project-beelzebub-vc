-- Starter staging model: normalize status/payment_method and deduplicate orders_cdc
-- keeping only the latest version per order_id (breaking ties by updated_at DESC).
select
    order_id,
    cast(version as bigint) as version,
    merchant_id,
    user_id,
    status,
    cast(amount_cents as bigint) as amount_cents,
    cast(fee_cents as bigint) as fee_cents,
    payment_method,
    created_at,
    updated_at
from {{ source('raw_payments', 'orders_cdc') }}
