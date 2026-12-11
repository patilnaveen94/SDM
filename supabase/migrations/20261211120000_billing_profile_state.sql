-- The admin app saves billing details under 'sdm_billing_profile', which the original
-- key list did not allow, so those saves were rejected. This adds the key.

alter table public.sdm_app_state drop constraint if exists sdm_app_state_valid_key;
alter table public.sdm_app_state add constraint sdm_app_state_valid_key check (
  key in (
    'sdm_gear_inventory',
    'sdm_orders',
    'sdm_updates',
    'sdm_customer_profiles',
    'sdm_quotations',
    'sdm_partners',
    'sdm_media_config',
    'sdm_billing_profile'
  )
);

create or replace function public.sdm_save_app_state(
  p_key text,
  p_data jsonb,
  p_expected_revision bigint
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  saved_revision bigint;
begin
  if not (select public.sdm_is_admin()) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  if p_key not in (
    'sdm_gear_inventory',
    'sdm_orders',
    'sdm_updates',
    'sdm_customer_profiles',
    'sdm_quotations',
    'sdm_partners',
    'sdm_media_config',
    'sdm_billing_profile'
  ) then
    raise exception 'Unsupported state key' using errcode = '22023';
  end if;
  if p_data is null or pg_column_size(p_data) > 5000000 then
    raise exception 'Invalid or oversized state payload' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(74613820);
  insert into public.sdm_app_state as current_state (key, data, revision, updated_at)
  values (p_key, p_data, 1, now())
  on conflict (key) do update
  set data = excluded.data,
      revision = current_state.revision + 1,
      updated_at = now()
  where current_state.revision = p_expected_revision
  returning revision into saved_revision;

  if saved_revision is null then
    raise exception 'Business data changed in another session. Reload before saving.'
      using errcode = '40001';
  end if;
  return saved_revision;
end;
$$;

revoke all on function public.sdm_save_app_state(text, jsonb, bigint) from public, anon;
grant execute on function public.sdm_save_app_state(text, jsonb, bigint) to authenticated;
