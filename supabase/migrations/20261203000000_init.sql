-- =====================================================================
-- CCTV Quotation / Invoice app — database schema
-- Run this whole file once in Supabase: Dashboard -> SQL Editor -> New query -> Run
-- Safe to re-run: it uses "if not exists" / "create or replace" where possible.
-- =====================================================================

-- ---------- TABLES ----------------------------------------------------

create table if not exists public.profiles (
  user_id             uuid primary key references auth.users(id) on delete cascade,
  business_name       text not null default '',
  phone               text not null default '',
  address             text not null default '',
  invoice_footer_note text not null default 'Cameras walata 3 year warranty (activate karapu dawase indan). Thank you!',
  invoice_prefix      text not null default 'INV',
  quotation_prefix    text not null default 'Q',
  updated_at          timestamptz not null default now()
);

create table if not exists public.products (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  category    text not null default 'Other',
  name        text not null,
  model       text not null default '',
  cost_price  numeric(12,2) not null default 0 check (cost_price >= 0),
  sell_price  numeric(12,2) not null default 0 check (sell_price >= 0),
  active      boolean not null default true,
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now()
);
create index if not exists products_user_idx on public.products(user_id, sort_order);

create table if not exists public.customers (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name        text not null,
  phone       text not null default '',
  address     text not null default '',
  notes       text not null default '',
  created_at  timestamptz not null default now()
);
create index if not exists customers_user_idx on public.customers(user_id, name);

create table if not exists public.invoices (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null default auth.uid() references auth.users(id) on delete cascade,
  number            text not null default '',          -- filled by trigger, e.g. Q-2612-0001
  type              text not null check (type in ('quotation','invoice')),
  customer_id       uuid references public.customers(id) on delete restrict,
  date              date not null default ((now() at time zone 'Asia/Colombo')::date),
  discount          numeric(12,2) not null default 0 check (discount >= 0),
  advance_paid      numeric(12,2) not null default 0 check (advance_paid >= 0),
  status            text not null default 'draft' check (status in ('draft','sent','paid')),
  notes             text not null default '',
  converted_from_id uuid references public.invoices(id) on delete set null,  -- invoice made from a quotation
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create unique index if not exists invoices_user_number_uq on public.invoices(user_id, number);
create index if not exists invoices_user_date_idx on public.invoices(user_id, date desc, created_at desc);

-- Prices are COPIED here at time of sale, so changing product prices never changes old bills.
create table if not exists public.invoice_items (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  invoice_id  uuid not null references public.invoices(id) on delete cascade,
  product_id  uuid references public.products(id) on delete set null,   -- null = custom item
  name        text not null,
  model       text not null default '',
  qty         numeric(10,2) not null default 1 check (qty >= 0),
  unit_cost   numeric(12,2) not null default 0 check (unit_cost >= 0),
  unit_sell   numeric(12,2) not null default 0 check (unit_sell >= 0),
  sort_order  integer not null default 0
);
create index if not exists invoice_items_invoice_idx on public.invoice_items(invoice_id, sort_order);

-- Running number per user / type / month (YYMM)
create table if not exists public.invoice_counters (
  user_id  uuid not null references auth.users(id) on delete cascade,
  type     text not null,
  period   text not null,           -- 'YYMM'
  last_no  integer not null default 0,
  primary key (user_id, type, period)
);

-- ---------- ROW LEVEL SECURITY ------------------------------------------
-- Every user only sees their own rows.

alter table public.profiles         enable row level security;
alter table public.products         enable row level security;
alter table public.customers        enable row level security;
alter table public.invoices         enable row level security;
alter table public.invoice_items    enable row level security;
alter table public.invoice_counters enable row level security;

drop policy if exists "own profile" on public.profiles;
create policy "own profile" on public.profiles for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists "own products" on public.products;
create policy "own products" on public.products for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists "own customers" on public.customers;
create policy "own customers" on public.customers for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists "own invoices" on public.invoices;
create policy "own invoices" on public.invoices for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and (customer_id is null or exists (
      select 1 from public.customers c where c.id = customer_id and c.user_id = (select auth.uid())))
  );

drop policy if exists "own invoice items" on public.invoice_items;
create policy "own invoice items" on public.invoice_items for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.invoices i where i.id = invoice_id and i.user_id = (select auth.uid()))
  );

drop policy if exists "own counters" on public.invoice_counters;
create policy "own counters" on public.invoice_counters for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Only logged-in users can touch the tables; anonymous visitors get nothing.
revoke all on public.profiles, public.products, public.customers, public.invoices,
              public.invoice_items, public.invoice_counters from anon;
grant select, insert, update, delete on public.profiles, public.products, public.customers,
              public.invoices, public.invoice_items, public.invoice_counters to authenticated;

-- ---------- AUTO NUMBER: Q-2612-0001 / INV-2612-0001 ---------------------

create or replace function public.assign_invoice_number()
returns trigger language plpgsql set search_path = public as $$
declare
  v_period text := to_char(new.date, 'YYMM');
  v_prefix text;
  v_no     integer;
begin
  if coalesce(new.number, '') <> '' then
    return new;
  end if;

  select case when new.type = 'quotation' then nullif(quotation_prefix, '') else nullif(invoice_prefix, '') end
    into v_prefix from public.profiles where user_id = new.user_id;
  v_prefix := coalesce(v_prefix, case when new.type = 'quotation' then 'Q' else 'INV' end);

  insert into public.invoice_counters as c (user_id, type, period, last_no)
  values (new.user_id, new.type, v_period, 1)
  on conflict (user_id, type, period) do update set last_no = c.last_no + 1
  returning last_no into v_no;

  new.number := v_prefix || '-' || v_period || '-' || lpad(v_no::text, 4, '0');
  return new;
end $$;

drop trigger if exists invoices_assign_number on public.invoices;
create trigger invoices_assign_number before insert on public.invoices
  for each row execute function public.assign_invoice_number();

-- ---------- LIST VIEW WITH TOTALS ---------------------------------------
-- security_invoker = true -> the view obeys the RLS of the person asking.

create or replace view public.invoice_list with (security_invoker = true) as
select
  i.id, i.user_id, i.number, i.type, i.customer_id, i.date, i.discount, i.advance_paid,
  i.status, i.notes, i.converted_from_id, i.created_at, i.updated_at,
  coalesce(c.name, '')  as customer_name,
  coalesce(c.phone, '') as customer_phone,
  coalesce(t.subtotal, 0)                                   as subtotal,
  coalesce(t.subtotal, 0) - i.discount                      as total,
  coalesce(t.total_cost, 0)                                 as total_cost,
  coalesce(t.subtotal, 0) - i.discount - coalesce(t.total_cost, 0) as profit,
  coalesce(t.subtotal, 0) - i.discount - i.advance_paid     as balance,
  coalesce(t.item_count, 0)                                 as item_count
from public.invoices i
left join public.customers c on c.id = i.customer_id
left join (
  select invoice_id,
         sum(qty * unit_sell) as subtotal,
         sum(qty * unit_cost) as total_cost,
         count(*)             as item_count
  from public.invoice_items group by invoice_id
) t on t.invoice_id = i.id;

revoke all on public.invoice_list from anon;
grant select on public.invoice_list to authenticated;

-- ---------- RPC FUNCTIONS (all run as the logged-in user, so RLS applies) --

-- Save a whole bill (header + all lines) in one go. Creates if no id, else updates.
create or replace function public.save_invoice(p jsonb)
returns uuid language plpgsql security invoker set search_path = public as $$
declare
  v_id uuid := nullif(p->>'id', '')::uuid;
begin
  if v_id is null then
    insert into public.invoices (type, customer_id, date, discount, advance_paid, status, notes)
    values (
      coalesce(p->>'type', 'quotation'),
      nullif(p->>'customer_id', '')::uuid,
      coalesce(nullif(p->>'date', '')::date, (now() at time zone 'Asia/Colombo')::date),
      coalesce((p->>'discount')::numeric, 0),
      coalesce((p->>'advance_paid')::numeric, 0),
      coalesce(p->>'status', 'draft'),
      coalesce(p->>'notes', '')
    ) returning id into v_id;
  else
    update public.invoices set
      customer_id  = nullif(p->>'customer_id', '')::uuid,
      date         = coalesce(nullif(p->>'date', '')::date, date),
      discount     = coalesce((p->>'discount')::numeric, 0),
      advance_paid = coalesce((p->>'advance_paid')::numeric, 0),
      status       = coalesce(p->>'status', status),
      notes        = coalesce(p->>'notes', ''),
      updated_at   = now()
    where id = v_id;
    if not found then
      raise exception 'Bill not found';
    end if;
    delete from public.invoice_items where invoice_id = v_id;
  end if;

  insert into public.invoice_items (invoice_id, product_id, name, model, qty, unit_cost, unit_sell, sort_order)
  select v_id,
         nullif(x->>'product_id', '')::uuid,
         coalesce(x->>'name', ''),
         coalesce(x->>'model', ''),
         coalesce((x->>'qty')::numeric, 1),
         coalesce((x->>'unit_cost')::numeric, 0),
         coalesce((x->>'unit_sell')::numeric, 0),
         ord::int
  from jsonb_array_elements(coalesce(p->'items', '[]'::jsonb)) with ordinality as t(x, ord);

  return v_id;
end $$;

-- Copy a bill (header + lines) into a new bill of the given type.
create or replace function public.copy_invoice(p_id uuid, p_type text, p_link boolean)
returns uuid language plpgsql security invoker set search_path = public as $$
declare
  v_new uuid;
begin
  insert into public.invoices (type, customer_id, date, discount, advance_paid, status, notes, converted_from_id)
  select p_type, customer_id, (now() at time zone 'Asia/Colombo')::date, discount, advance_paid, 'draft', notes,
         case when p_link then id end
  from public.invoices where id = p_id
  returning id into v_new;
  if v_new is null then
    raise exception 'Bill not found';
  end if;

  insert into public.invoice_items (invoice_id, product_id, name, model, qty, unit_cost, unit_sell, sort_order)
  select v_new, product_id, name, model, qty, unit_cost, unit_sell, sort_order
  from public.invoice_items where invoice_id = p_id;
  return v_new;
end $$;

-- One-click: quotation -> invoice. If already converted, returns the existing invoice.
create or replace function public.convert_quotation(p_id uuid)
returns uuid language plpgsql security invoker set search_path = public as $$
declare
  v_existing uuid;
  v_type text;
begin
  select type into v_type from public.invoices where id = p_id;
  if v_type is null then raise exception 'Quotation not found'; end if;
  if v_type <> 'quotation' then raise exception 'This is already an invoice'; end if;

  select id into v_existing from public.invoices where converted_from_id = p_id and type = 'invoice' limit 1;
  if v_existing is not null then
    return v_existing;
  end if;
  return public.copy_invoice(p_id, 'invoice', true);
end $$;

create or replace function public.duplicate_invoice(p_id uuid)
returns uuid language plpgsql security invoker set search_path = public as $$
declare v_type text;
begin
  select type into v_type from public.invoices where id = p_id;
  if v_type is null then raise exception 'Bill not found'; end if;
  return public.copy_invoice(p_id, v_type, false);
end $$;

-- Increase all sell prices by a percentage. p_round = 0 (keep cents) or e.g. 10 (round to nearest Rs 10).
create or replace function public.bulk_increase_sell_prices(p_percent numeric, p_round integer default 0)
returns integer language plpgsql security invoker set search_path = public as $$
declare v_count integer;
begin
  update public.products
     set sell_price = case
           when coalesce(p_round, 0) > 0 then round(sell_price * (1 + p_percent / 100) / p_round) * p_round
           else round(sell_price * (1 + p_percent / 100), 2)
         end
   where user_id = auth.uid();
  get diagnostics v_count = row_count;
  return v_count;
end $$;

revoke execute on function public.save_invoice(jsonb), public.copy_invoice(uuid, text, boolean),
  public.convert_quotation(uuid), public.duplicate_invoice(uuid),
  public.bulk_increase_sell_prices(numeric, integer) from public, anon;
grant execute on function public.save_invoice(jsonb), public.copy_invoice(uuid, text, boolean),
  public.convert_quotation(uuid), public.duplicate_invoice(uuid),
  public.bulk_increase_sell_prices(numeric, integer) to authenticated;

-- ---------- NEW USER SETUP ----------------------------------------------
-- When a login user is created: make their profile and (if seed.sql was run) copy the default product list.

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (user_id) values (new.id) on conflict do nothing;
  begin
    perform public._seed_products_for(new.id);
  exception when undefined_function then
    null;  -- seed.sql not run yet; the app will offer to load products later
  end;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Profiles for users that already existed before this migration
insert into public.profiles (user_id) select id from auth.users on conflict do nothing;
