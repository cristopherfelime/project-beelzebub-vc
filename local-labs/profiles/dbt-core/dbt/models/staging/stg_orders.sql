with ranked as (
    select
        order_id,
        customer_id,
        order_date,
        status,
        amount_cents,
        updated_at,
        row_number() over (
            partition by order_id
            order by updated_at desc, ingestion_seq desc
        ) as rn
    from {{ source('raw', 'orders_raw') }}
)
select
    order_id,
    customer_id,
    order_date,
    status,
    amount_cents,
    updated_at
from ranked
where rn = 1
