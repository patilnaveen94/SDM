create or replace function public.sdm_get_public_state()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'sdm_gear_inventory',
      coalesce((
        select jsonb_agg(gear_items.item - 'serialNumber')
        from public.sdm_app_state state
        cross join lateral jsonb_array_elements(state.data) as gear_items(item)
        where state.key = 'sdm_gear_inventory'
          and (gear_items.item->>'publiclyVisible') is distinct from 'false'
      ), '[]'::jsonb),
    'sdm_updates',
      coalesce((
        select jsonb_agg(post order by post->>'createdAt' desc)
        from public.sdm_app_state state
        cross join lateral jsonb_array_elements(state.data) post
        where state.key = 'sdm_updates' and post->>'published' = 'true'
      ), '[]'::jsonb),
    'sdm_partners',
      coalesce((
        select jsonb_agg(partner order by (partner->>'displayOrder')::integer)
        from public.sdm_app_state state
        cross join lateral jsonb_array_elements(state.data) partner
        where state.key = 'sdm_partners' and partner->>'active' = 'true'
      ), '[]'::jsonb),
    'sdm_media_config',
      (select data from public.sdm_app_state where key = 'sdm_media_config')
  );
$$;

revoke all on function public.sdm_get_public_state() from public;
grant execute on function public.sdm_get_public_state() to anon, authenticated;
