with source_orders as (
    select
        order_id,
        cast(version as bigint) as version,
        merchant_id,
        user_id,
        lower(trim(status)) as status,
        cast(amount_cents as bigint) as amount_cents,
        cast(fee_cents as bigint) as fee_cents,
        lower(trim(payment_method)) as payment_method,
        created_at,
        updated_at
    from {{ source('raw_payments', 'orders_cdc') }}
),
deduped as (
    select
        *,
        row_number() over (
            partition by order_id
            order by version desc, updated_at desc
        ) as _rn
    from source_orders
)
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
from deduped
where _rn = 1
