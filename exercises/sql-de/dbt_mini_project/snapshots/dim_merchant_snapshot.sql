{% snapshot dim_merchant_snapshot %}

{{
  config(
    target_schema='snapshots',
    unique_key='merchant_id',
    strategy='check',
    check_cols=['tier', 'category'],
    invalidate_hard_deletes=True
  )
}}

select
    merchant_id,
    merchant_name,
    category,
    tier,
    updated_at
from {{ source('raw_payments', 'merchants') }}

{% endsnapshot %}
