{% snapshot snap_customers %}
{{
    config(
        target_schema='snapshots',
        unique_key='customer_id',
        strategy='timestamp',
        updated_at='updated_at'
    )
}}

select
    customer_id,
    tier,
    region,
    updated_at
from {{ source('raw', 'customers_raw') }}

{% endsnapshot %}
