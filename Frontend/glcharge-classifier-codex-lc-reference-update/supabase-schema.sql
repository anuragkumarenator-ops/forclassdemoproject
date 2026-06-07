create table if not exists public.gl_charges (
  id uuid primary key,
  created_at timestamptz not null default now(),
  maker_email text not null,
  checker_email text,
  authorised_at timestamptz,
  charge_type text not null,
  amount numeric not null default 0,
  description text not null,
  branch text not null,
  lc_reference text,
  applicant_name text,
  gl_head_code text not null,
  gl_head_name text not null,
  cost_centre text not null,
  gst_applicable text not null,
  gst_rate text not null,
  gst_amount numeric not null default 0,
  confidence text not null,
  reasoning text not null,
  status text not null default 'pending',
  month_year text not null,
  constraint gl_charges_status_check check (status in ('pending', 'authorised'))
);

alter table public.gl_charges
  add column if not exists maker_email text,
  add column if not exists checker_email text,
  add column if not exists authorised_at timestamptz,
  add column if not exists lc_reference text,
  add column if not exists applicant_name text,
  add column if not exists status text default 'pending',
  add column if not exists month_year text,
  add column if not exists gst_amount numeric default 0;

alter table public.gl_charges
  alter column maker_email drop not null,
  alter column status set default 'pending';

do $$
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'gl_charges'
      and column_name = 'user_id'
  ) then
    alter table public.gl_charges alter column user_id drop not null;
  end if;
end $$;

create index if not exists gl_charges_branch_created_idx
  on public.gl_charges (branch, created_at desc);

create index if not exists gl_charges_status_branch_idx
  on public.gl_charges (status, branch);

alter table public.gl_charges enable row level security;

drop policy if exists "gl_charges_demo_select" on public.gl_charges;
drop policy if exists "gl_charges_demo_insert" on public.gl_charges;
drop policy if exists "gl_charges_demo_update" on public.gl_charges;
drop policy if exists "gl_charges_demo_delete_pending" on public.gl_charges;

create policy "gl_charges_demo_select"
  on public.gl_charges for select
  using (true);

create policy "gl_charges_demo_insert"
  on public.gl_charges for insert
  with check (true);

create policy "gl_charges_demo_update"
  on public.gl_charges for update
  using (true)
  with check (true);

create policy "gl_charges_demo_delete_pending"
  on public.gl_charges for delete
  using (status = 'pending');
