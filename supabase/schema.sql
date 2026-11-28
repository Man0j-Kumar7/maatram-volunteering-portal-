 -- MAATRAM Volunteering Portal schema for Supabase (PostgreSQL)
-- Run in Supabase SQL Editor. Never expose the service_role key in browser code.
create extension if not exists pgcrypto;

do $$ begin
  create type public.maatram_role as enum ('student','alumni','office');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.contribution_status as enum ('pending','approved','rejected');
exception when duplicate_object then null; end $$;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role public.maatram_role not null,
  full_name text not null,
  email text,
  registration_number text,
  maatram_id text,
  college text,
  department text,
  academic_year text check (academic_year is null or academic_year in ('1st Year','2nd Year','3rd Year','4th Year')),
  zone text check (zone is null or zone in ('Zone I','Zone II','Zone III')),
  phone text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists profiles_registration_number_unique on public.profiles(registration_number) where registration_number is not null;
create unique index if not exists profiles_maatram_id_unique on public.profiles(maatram_id) where maatram_id is not null;

create table if not exists public.volunteering_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
insert into public.volunteering_categories(name) values
 ('School Visit'),('PV'),('KK'),('Siragugal'),('Kudugala'),('Televerification'),('Office')
on conflict(name) do nothing;

create table if not exists public.contributions (
  id uuid primary key default gen_random_uuid(),
  volunteer_id uuid not null references public.profiles(id) on delete cascade,
  category_id uuid not null references public.volunteering_categories(id),
  activity_date date not null,
  description text,
  hours numeric(7,2) check (hours is null or hours >= 0),
  points numeric(10,2), -- remains NULL until Maatram defines its official scoring rules
  status public.contribution_status not null default 'pending',
  verified_by uuid references public.profiles(id),
  verified_at timestamptz,
  duplicate_of uuid references public.contributions(id),
  review_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists contributions_volunteer_idx on public.contributions(volunteer_id);
create index if not exists contributions_status_idx on public.contributions(status);
create index if not exists contributions_category_idx on public.contributions(category_id);

create or replace function public.handle_new_maatram_user()
returns trigger language plpgsql security definer set search_path=public as $$
declare chosen_role public.maatram_role;
begin
  if coalesce(new.raw_user_meta_data->>'role','student') not in ('student','alumni','office') then
    raise exception 'Invalid Maatram account role';
  end if;
  if new.raw_user_meta_data->>'role'='office' and coalesce(new.raw_app_meta_data->>'maatram_office_invite','false') <> 'true' then
    raise exception 'Office Team accounts require a trusted administrator invitation';
  end if;
  chosen_role := coalesce(new.raw_user_meta_data->>'role','student')::public.maatram_role;
  insert into public.profiles(id,role,full_name,email,registration_number,maatram_id,college,department,academic_year,zone,phone)
  values(new.id,chosen_role,coalesce(new.raw_user_meta_data->>'full_name',split_part(new.email,'@',1)),new.email,
    nullif(new.raw_user_meta_data->>'registration_number',''),nullif(new.raw_user_meta_data->>'maatram_id',''),
    nullif(new.raw_user_meta_data->>'college',''),nullif(new.raw_user_meta_data->>'department',''),
    nullif(new.raw_user_meta_data->>'academic_year',''),nullif(new.raw_user_meta_data->>'zone',''),nullif(new.raw_user_meta_data->>'phone',''));
  return new;
end; $$;
drop trigger if exists on_maatram_auth_user_created on auth.users;
create trigger on_maatram_auth_user_created after insert on auth.users
for each row execute procedure public.handle_new_maatram_user();

create or replace function public.protect_maatram_role()
returns trigger language plpgsql as $$
begin
  if new.role <> old.role then raise exception 'Account role cannot be changed by the account owner'; end if;
  if new.email is distinct from old.email then raise exception 'Update your login email through account security, not profile editing'; end if;
  if new.registration_number is distinct from old.registration_number then raise exception 'Registration number changes require administrator verification'; end if;
  new.updated_at := now(); return new;
end; $$;
drop trigger if exists protect_maatram_role_trigger on public.profiles;
create trigger protect_maatram_role_trigger before update on public.profiles
for each row execute procedure public.protect_maatram_role();

create or replace function public.validate_maatram_contribution()
returns trigger language plpgsql security definer set search_path=public as $$
declare volunteer_role public.maatram_role;
begin
  select role into volunteer_role from public.profiles where id=new.volunteer_id;
  if volunteer_role not in ('student','alumni') then raise exception 'Only student and alumni accounts can submit volunteer contributions'; end if;
  if new.volunteer_id <> auth.uid() then raise exception 'A volunteer can submit contributions only for their own account'; end if;
  if new.status <> 'pending' or new.verified_by is not null or new.verified_at is not null or new.points is not null then
    raise exception 'Volunteer submissions must start as pending and unscored';
  end if;
  return new;
end; $$;
drop trigger if exists validate_maatram_contribution_trigger on public.contributions;
create trigger validate_maatram_contribution_trigger before insert on public.contributions
for each row execute procedure public.validate_maatram_contribution();

create or replace function public.track_maatram_contribution_review()
returns trigger language plpgsql as $$
begin
  if new.duplicate_of is not null then
    if new.duplicate_of=new.id then raise exception 'A contribution cannot be a duplicate of itself'; end if;
    new.status := 'rejected';
    new.review_note := coalesce(new.review_note,'Marked as a duplicate contribution');
  end if;
  if new.status in ('approved','rejected') and old.status is distinct from new.status then
    new.verified_by := auth.uid();
    new.verified_at := now();
  end if;
  return new;
end; $$;
drop trigger if exists track_maatram_contribution_review_trigger on public.contributions;
create trigger track_maatram_contribution_review_trigger before update on public.contributions
for each row execute procedure public.track_maatram_contribution_review();

create or replace function public.set_contribution_updated_at()
returns trigger language plpgsql as $$ begin new.updated_at:=now(); return new; end; $$;
drop trigger if exists contribution_updated_at on public.contributions;
create trigger contribution_updated_at before update on public.contributions
for each row execute procedure public.set_contribution_updated_at();

create or replace function public.is_maatram_office()
returns boolean language sql stable security definer set search_path=public as $$
  select exists(select 1 from public.profiles where id=auth.uid() and role='office');
$$;
revoke all on function public.is_maatram_office() from public;
grant execute on function public.is_maatram_office() to authenticated;

alter table public.profiles enable row level security;
alter table public.volunteering_categories enable row level security;
alter table public.contributions enable row level security;

drop policy if exists "profiles read self or office" on public.profiles;
create policy "profiles read self or office" on public.profiles for select to authenticated
using (id=auth.uid() or public.is_maatram_office());
drop policy if exists "profiles update self" on public.profiles;
create policy "profiles update self" on public.profiles for update to authenticated
using (id=auth.uid()) with check (id=auth.uid());
-- Profile creation is handled only by the trusted auth trigger.

drop policy if exists "categories visible to signed in users" on public.volunteering_categories;
create policy "categories visible to signed in users" on public.volunteering_categories for select to authenticated using (active=true);

drop policy if exists "contributions visible when approved or owned" on public.contributions;
create policy "contributions visible when approved or owned" on public.contributions for select to authenticated
using (status='approved' or volunteer_id=auth.uid() or public.is_maatram_office());
drop policy if exists "volunteers submit own pending contributions" on public.contributions;
create policy "volunteers submit own pending contributions" on public.contributions for insert to authenticated
with check (volunteer_id=auth.uid() and status='pending' and verified_by is null and verified_at is null and points is null);
drop policy if exists "office reviews contributions" on public.contributions;
create policy "office reviews contributions" on public.contributions for update to authenticated
using (public.is_maatram_office())
with check (public.is_maatram_office());

-- Safe public-to-authenticated leaderboard view: no email or phone is exposed.
create or replace view public.leaderboard_profiles as
select id,role,full_name,maatram_id,registration_number,college,academic_year,zone,avatar_url
from public.profiles;

create or replace view public.verified_contribution_totals as
select p.id as volunteer_id,p.role,p.full_name,p.maatram_id,p.registration_number,p.college,p.academic_year,p.zone,p.avatar_url,
 count(c.id)::integer as activity_count,coalesce(sum(c.hours),0)::numeric(10,2) as total_hours,
 sum(c.points)::numeric(10,2) as total_points
from public.profiles p left join public.contributions c on c.volunteer_id=p.id and c.status='approved'
where p.role in ('student','alumni') group by p.id;

grant select on public.leaderboard_profiles,public.verified_contribution_totals to authenticated;

-- Public avatar bucket. Only the authenticated owner can upload into their own folder.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('avatars','avatars',true,3145728,array['image/png','image/jpeg','image/webp'])
on conflict(id) do update set public=true,file_size_limit=3145728,allowed_mime_types=array['image/png','image/jpeg','image/webp'];
drop policy if exists "users upload own avatar" on storage.objects;
create policy "users upload own avatar" on storage.objects for insert to authenticated
with check (bucket_id='avatars' and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists "users update own avatar" on storage.objects;
create policy "users update own avatar" on storage.objects for update to authenticated
using (bucket_id='avatars' and (storage.foldername(name))[1]=auth.uid()::text)
with check (bucket_id='avatars' and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists "users delete own avatar" on storage.objects;
create policy "users delete own avatar" on storage.objects for delete to authenticated
using (bucket_id='avatars' and (storage.foldername(name))[1]=auth.uid()::text);
