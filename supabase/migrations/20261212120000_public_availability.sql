-- Date-based gear availability for the public website, and a server-side check on rental enquiries.
-- Returns only unit counts per gear item: no order or customer details leave the database.

create or replace function public.sdm_get_public_availability(p_start date, p_end date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_now timestamp := now() at time zone 'Asia/Kolkata';
  v_from timestamp;
  v_to timestamp;
  v_result jsonb;
begin
  if p_start is null or p_end is null or p_end < p_start or p_end - p_start > 365 then
    raise exception 'Please choose valid rental dates' using errcode = '22023';
  end if;
  v_from := p_start::timestamp;
  v_to := p_end + time '23:59:59';

  with gear as (
    select item->>'id' as gear_id,
           coalesce((item->>'totalStock')::numeric, 0)::int as total,
           coalesce((item->>'currentlyRented')::numeric, 0)::int as rented,
           (item->>'available') is distinct from 'false' as rentable
    from public.sdm_app_state s
    cross join lateral jsonb_array_elements(s.data) as item
    where s.key = 'sdm_gear_inventory' and (item->>'publiclyVisible') is distinct from 'false'
  ),
  orders as (
    select o, row_number() over () as n
    from public.sdm_app_state s
    cross join lateral jsonb_array_elements(s.data) as o
    where s.key = 'sdm_orders' and o->>'type' = 'rental'
  ),
  lines as (
    select n, o, line->>'gearId' as gear_id, sum((line->>'quantity')::numeric)::int as quantity
    from orders
    cross join lateral jsonb_array_elements(o->'items') as line
    group by n, o, line->>'gearId'
  ),
  usage as (
    select gear_id,
           o->>'status' in ('returned_pending_payment', 'settled') as closed,
           greatest(quantity - coalesce((o->'returnedItems'->>gear_id)::numeric, 0)::int, 0) as outstanding,
           coalesce((
             select sum((m->>'quantity')::numeric)::int
             from jsonb_array_elements(coalesce(o->'missingItems', '[]'::jsonb)) as m
             where m->>'gearId' = lines.gear_id
           ), 0) as missing,
           (o->>'startDate')::date + coalesce(nullif(o->>'startTime', ''), '00:00')::time as starts,
           (o->>'endDate')::date + coalesce(nullif(o->>'endTime', ''), '23:59:59')::time as deadline,
           o->>'deliveryStatus' as delivery
    from lines
  ),
  open_usage as (
    select *,
           coalesce(delivery = 'delivered' or (delivery is distinct from 'pending' and starts <= v_now), false) as handed,
           least(outstanding, missing) as lost
    from usage
    where not closed and outstanding > 0
  ),
  bookings as (
    -- Missing units never come back.
    select gear_id, lost as quantity, starts, 'infinity'::timestamp as ends from open_usage where lost > 0
    union all
    -- A late unit is still out, so it blocks an immediate pick-up. Uncollected bookings lapse.
    select gear_id, outstanding - lost, starts,
           case when handed and deadline < v_now then v_now + interval '1 minute' else deadline end
    from open_usage
    where outstanding > lost and (handed or deadline >= v_now)
  ),
  held as (
    select g.gear_id,
           coalesce(sum(u.outstanding) filter (where not u.closed), 0)::int as committed,
           coalesce(sum(u.missing) filter (where u.closed), 0)::int as written_off
    from gear g
    left join usage u on u.gear_id = g.gear_id
    group by g.gear_id
  ),
  peaks as (
    select g.gear_id,
           coalesce(max((
             select coalesce(sum(b.quantity), 0) from bookings b
             where b.gear_id = g.gear_id and b.starts < v_to and b.ends > v_from
               and b.starts <= moment.at and b.ends > moment.at
           )), 0)::int as peak
    from gear g
    cross join lateral (
      select v_from as at
      union
      select b.starts from bookings b where b.gear_id = g.gear_id and b.starts > v_from and b.starts < v_to
    ) as moment
    group by g.gear_id
  )
  select coalesce(jsonb_object_agg(g.gear_id, case when g.rentable then greatest(
           g.total - greatest(g.rented - h.committed - h.written_off, 0) - h.written_off - p.peak, 0) else 0 end), '{}'::jsonb)
  into v_result
  from gear g
  join held h using (gear_id)
  join peaks p using (gear_id);

  return v_result;
end;
$$;

revoke all on function public.sdm_get_public_availability(date, date) from public;
grant execute on function public.sdm_get_public_availability(date, date) to anon, authenticated;

create or replace function public.sdm_submit_quote_request(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  request_id text;
  phone text;
  cleaned_payload jsonb;
  free_units jsonb;
  wanted record;
begin
  if p_payload is null or pg_column_size(p_payload) > 100000 then
    raise exception 'Invalid request payload' using errcode = '22023';
  end if;

  phone := regexp_replace(coalesce(p_payload->>'customerPhone', ''), '[^0-9]', '', 'g');
  if length(trim(coalesce(p_payload->>'customerName', ''))) not between 2 and 120
    or length(phone) not between 8 and 15
    or length(trim(coalesce(p_payload->>'customerEmail', ''))) > 254
    or coalesce(p_payload->>'customerEmail', '') !~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    or length(coalesce(p_payload->>'message', '')) > 3000
    or length(trim(coalesce(p_payload->>'eventType', ''))) not between 1 and 120
    or coalesce(p_payload->>'requestedDate', '') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
  then
    raise exception 'Please check the contact and event details' using errcode = '22023';
  end if;
  if nullif(p_payload->>'requestedEndDate', '') is not null
    and (p_payload->>'requestedEndDate') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
  then
    raise exception 'Invalid return date' using errcode = '22023';
  end if;
  if jsonb_typeof(p_payload->'rentalItems') = 'array'
    and jsonb_array_length(p_payload->'rentalItems') > 50
  then
    raise exception 'Too many items in request' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(74613820);
  perform pg_advisory_xact_lock(74613819);
  if (select count(*) from public.sdm_quote_requests where created_at > now() - interval '1 hour') >= 50 then
    raise exception 'The enquiry service is temporarily busy. Please call us directly.'
      using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.sdm_quote_requests
    where customer_phone = phone and created_at > now() - interval '10 minutes'
  ) then
    raise exception 'A recent request was already received for this phone number'
      using errcode = 'P0001';
  end if;

  -- Never accept more units than are free on the requested dates.
  if p_payload->>'requestType' = 'rental' and jsonb_typeof(p_payload->'rentalItems') = 'array' then
    free_units := public.sdm_get_public_availability(
      (p_payload->>'requestedDate')::date,
      coalesce(nullif(p_payload->>'requestedEndDate', ''), p_payload->>'requestedDate')::date);
    for wanted in
      select line->>'gearId' as gear_id, min(line->>'gearName') as gear_name,
             sum((line->>'quantity')::numeric) as quantity, min((line->>'quantity')::numeric) as smallest
      from jsonb_array_elements(p_payload->'rentalItems') as line
      group by line->>'gearId'
    loop
      if wanted.smallest is null or wanted.smallest < 1 then
        raise exception 'Invalid item quantity' using errcode = '22023';
      end if;
      if wanted.quantity > coalesce((free_units->>wanted.gear_id)::int, 0) then
        raise exception 'Not enough quantity of % on those dates (% available)',
          left(coalesce(wanted.gear_name, 'this item'), 120), coalesce((free_units->>wanted.gear_id)::int, 0)
          using errcode = 'P0001';
      end if;
    end loop;
  end if;

  request_id := coalesce(nullif(p_payload->>'id', ''), gen_random_uuid()::text);
  cleaned_payload := p_payload || jsonb_build_object(
    'id', request_id,
    'customerPhone', phone,
    'status', 'pending',
    'createdAt', now()
  );
  insert into public.sdm_quote_requests (id, payload, customer_phone)
  values (request_id, cleaned_payload, phone);
  return cleaned_payload;
end;
$$;

revoke all on function public.sdm_submit_quote_request(jsonb) from public;
grant execute on function public.sdm_submit_quote_request(jsonb) to anon, authenticated;

-- Free units per gear item for each of the next 90 days, so the website can say
-- "currently out, available from ..." and point out advance bookings. Counts only.
create or replace function public.sdm_get_public_calendar()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with today as (
    select (now() at time zone 'Asia/Kolkata')::date as day
  ),
  daily as (
    select offsets.n, entry.key as gear_id, entry.value as free
    from today
    cross join generate_series(0, 89) as offsets(n)
    cross join lateral jsonb_each(public.sdm_get_public_availability(today.day + offsets.n, today.day + offsets.n)) as entry
  ),
  grouped as (
    select gear_id, jsonb_agg(free order by n) as days from daily group by gear_id
  )
  select jsonb_build_object(
    'from', (select day from today),
    'free', coalesce((select jsonb_object_agg(gear_id, days) from grouped), '{}'::jsonb)
  );
$$;

revoke all on function public.sdm_get_public_calendar() from public;
grant execute on function public.sdm_get_public_calendar() to anon, authenticated;
