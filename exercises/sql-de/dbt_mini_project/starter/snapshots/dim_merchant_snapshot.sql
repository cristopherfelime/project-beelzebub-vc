{% snapshot dim_merchant_snapshot %}

{{
  config(
    target_schema='snapshots',
    unique_key='merchant_id',
    strategy='check',
    check_cols=[]
  )
}}

-- Starter snapshot: configure check_cols for merchant tier and category SCD2 tracking.
select
    merchant_id,
    merchant_name,
    category,
    tier,
    updated_at
from {{ source('raw_payments', 'merchants') }}

{% endsnapshot %}
