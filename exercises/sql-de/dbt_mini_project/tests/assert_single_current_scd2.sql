-- Singular dbt test failing whenever any merchant has != 1 active SCD Type 2 record
-- (catches both 0-active-row merchants and duplicate active records).
select
    merchant_id,
    sum(case when dbt_valid_to is null then 1 else 0 end) as active_records
from {{ ref('dim_merchant_snapshot') }}
group by merchant_id
having sum(case when dbt_valid_to is null then 1 else 0 end) != 1
