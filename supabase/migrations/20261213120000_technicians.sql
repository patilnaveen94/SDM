-- Adds the technician list ('sdm_technicians') to the private business state.
-- Also covers 'sdm_billing_profile', so this is safe whether or not the earlier billing script was run.
-- The public website functions do not read either key.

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
    'sdm_billing_profile',
    'sdm_technicians'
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
    'sdm_billing_profile',
    'sdm_technicians'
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

-- The one-time browser import must accept the same keys.
create or replace function public.sdm_import_legacy_state(
  p_entries jsonb,
  p_quote_requests jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  entry jsonb;
  state_key text;
  imported_keys jsonb := '{}'::jsonb;
begin
  if not (select public.sdm_is_admin()) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  if jsonb_typeof(p_entries) <> 'array' or jsonb_array_length(p_entries) > 9 then
    raise exception 'Invalid legacy state backup' using errcode = '22023';
  end if;
  if p_quote_requests is null or jsonb_typeof(p_quote_requests) <> 'array' then
    raise exception 'Invalid legacy quote backup' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(74613820);
  if exists (select 1 from public.sdm_app_state) then
    raise exception 'The business database is no longer empty. Refresh and review the current data.'
      using errcode = '40001';
  end if;

  for entry in select value from jsonb_array_elements(p_entries) order by value->>'key'
  loop
    state_key := entry->>'key';
    if state_key not in (
      'sdm_gear_inventory',
      'sdm_orders',
      'sdm_updates',
      'sdm_customer_profiles',
      'sdm_quotations',
      'sdm_partners',
      'sdm_media_config',
      'sdm_billing_profile',
      'sdm_technicians'
    ) or entry->'data' is null or pg_column_size(entry->'data') > 5000000 then
      raise exception 'Invalid legacy state entry' using errcode = '22023';
    end if;
    insert into public.sdm_app_state (key, data, revision, updated_at)
    values (state_key, entry->'data', 1, now());
    imported_keys := jsonb_set(imported_keys, array[state_key], '1'::jsonb, true);
  end loop;

  perform public.sdm_sync_quote_requests(p_quote_requests);
  return imported_keys;
end;
$$;

revoke all on function public.sdm_import_legacy_state(jsonb, jsonb) from public, anon;
grant execute on function public.sdm_import_legacy_state(jsonb, jsonb) to authenticated;
