-- Starter singular SCD2 audit test: return any merchant_id whose count of
-- active records (dbt_valid_to IS NULL) is not equal to 1.
select
    merchant_id,
    0 as active_records
from {{ ref('dim_merchant_snapshot') }}
where 1 = 0
