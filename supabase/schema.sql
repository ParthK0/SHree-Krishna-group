-- ============================================================================
-- Shree Krishna Group Transportation — Supabase Schema & RLS Policies
-- Run this in your Supabase SQL Editor (https://supabase.com/dashboard)
-- ============================================================================

-- 1. User Profiles (extends auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  phone text,
  email text,
  company_name text,
  gstin text,
  role text not null default 'customer' check (role in ('customer', 'driver', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Bookings (Freight, Parcel, Route Quotes)
create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  reference_id text unique not null,
  user_id uuid references auth.users(id) on delete set null,
  customer_name text not null,
  phone text not null,
  email text,
  company_name text,
  gst_number text,
  pickup_location text not null,
  drop_location text not null,
  goods_type text,
  weight text,
  load_type text,
  truck_type text,
  pickup_date text,
  estimated_price text,
  estimated_distance text,
  status text not null default 'pending' check (status in ('pending', 'quoted', 'confirmed', 'in_transit', 'delivered', 'cancelled')),
  quoted_amount_inr numeric(12, 2),
  advance_paid_inr numeric(12, 2) not null default 0,
  payment_status text not null default 'unpaid' check (payment_status in ('unpaid', 'partial', 'paid', 'refunded')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_bookings_user_id on public.bookings(user_id);
create index if not exists idx_bookings_phone on public.bookings(phone);

-- 3. Driver / Fleet Owner Vehicles
create table if not exists public.driver_vehicles (
  id uuid primary key default gen_random_uuid(),
  reference_id text unique not null,
  user_id uuid references auth.users(id) on delete set null,
  driver_name text not null,
  phone text not null,
  dl_number text not null,
  vehicle_number text not null,
  vehicle_type text not null,
  capacity text,
  current_location text,
  is_owner boolean not null default true,
  owner_name text,
  preferred_routes text,
  rc_doc_url text,
  dl_doc_url text,
  insurance_doc_url text,
  verification_status text not null default 'pending' check (verification_status in ('pending', 'verified', 'rejected')),
  is_available boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_driver_vehicles_user_id on public.driver_vehicles(user_id);
create index if not exists idx_driver_vehicles_phone on public.driver_vehicles(phone);

-- 4. General & Quick Enquiries
create table if not exists public.enquiries (
  id uuid primary key default gen_random_uuid(),
  reference_id text unique not null,
  user_id uuid references auth.users(id) on delete set null,
  name text not null,
  company text,
  phone text not null,
  email text,
  enquiry_type text,
  preferred_contact text,
  message text not null,
  status text not null default 'new' check (status in ('new', 'in_progress', 'resolved')),
  created_at timestamptz not null default now()
);

create index if not exists idx_enquiries_user_id on public.enquiries(user_id);

-- 5. Helper: Check if current authenticated user is admin
create or replace function public.is_admin()
returns boolean
language sql
security definer
stable
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

-- 6. Auto-create profile on signup (Google OAuth, Email, or Phone OTP)
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
as $$
declare
  requested_role text;
begin
  requested_role := coalesce(new.raw_user_meta_data->>'role', 'customer');
  -- Prevent self-elevation to admin during signup
  if requested_role not in ('customer', 'driver') then
    requested_role := 'customer';
  end if;

  insert into public.profiles (id, full_name, email, phone, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', ''),
    new.email,
    coalesce(new.phone, new.raw_user_meta_data->>'phone'),
    requested_role
  )
  on conflict (id) do update
    set email = coalesce(excluded.email, public.profiles.email),
        phone = coalesce(excluded.phone, public.profiles.phone),
        full_name = case
          when coalesce(public.profiles.full_name, '') = '' then excluded.full_name
          else public.profiles.full_name
        end,
        updated_at = now();

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- 7. Link past guest submissions to a user account by matching verified phone or email
create or replace function public.claim_guest_records(
  p_user_id uuid,
  p_phone text default null,
  p_email text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  verified_phone text;
  verified_email text;
  clean_phone text;
  clean_email text;
  bookings_claimed int := 0;
  drivers_claimed int := 0;
  enquiries_claimed int := 0;
begin
  -- Only trust verified phone/email from auth.users (prevent claiming arbitrary victims' records)
  select
    case when u.phone_confirmed_at is not null then u.phone else null end,
    case when u.email_confirmed_at is not null then u.email else null end
  into verified_phone, verified_email
  from auth.users u
  where u.id = p_user_id;

  clean_phone := right(regexp_replace(coalesce(verified_phone, ''), '\D', '', 'g'), 10);
  clean_email := nullif(lower(trim(coalesce(verified_email, ''))), '');

  if length(clean_phone) = 10 or clean_email is not null then
    update public.bookings
    set user_id = p_user_id, updated_at = now()
    where user_id is null
      and (
        (length(clean_phone) = 10 and right(regexp_replace(phone, '\D', '', 'g'), 10) = clean_phone)
        or (clean_email is not null and lower(trim(coalesce(email, ''))) = clean_email)
      );
    get diagnostics bookings_claimed = row_count;

    update public.driver_vehicles
    set user_id = p_user_id, updated_at = now()
    where user_id is null
      and length(clean_phone) = 10
      and right(regexp_replace(phone, '\D', '', 'g'), 10) = clean_phone;
    get diagnostics drivers_claimed = row_count;

    update public.enquiries
    set user_id = p_user_id
    where user_id is null
      and (
        (length(clean_phone) = 10 and right(regexp_replace(phone, '\D', '', 'g'), 10) = clean_phone)
        or (clean_email is not null and lower(trim(coalesce(email, ''))) = clean_email)
      );
    get diagnostics enquiries_claimed = row_count;
  end if;

  return jsonb_build_object(
    'bookingsClaimed', bookings_claimed,
    'driversClaimed', drivers_claimed,
    'enquiriesClaimed', enquiries_claimed
  );
end;
$$;

-- Restrict RPC execution to service_role only (prevents direct client RPC abuse)
revoke all on function public.claim_guest_records(uuid, text, text) from public, anon, authenticated;
grant execute on function public.claim_guest_records(uuid, text, text) to service_role;

-- 7b. Prevent non-admin users from self-elevating their role in public.profiles
create or replace function public.prevent_profile_role_escalation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.role is distinct from old.role then
    if coalesce(current_setting('role', true), '') <> 'service_role' and not public.is_admin() then
      raise exception 'Only administrators may change account roles.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_prevent_profile_role_escalation on public.profiles;
create trigger trg_prevent_profile_role_escalation
  before update on public.profiles
  for each row execute procedure public.prevent_profile_role_escalation();

-- 8. Row Level Security (RLS)
alter table public.profiles enable row level security;
alter table public.bookings enable row level security;
alter table public.driver_vehicles enable row level security;
alter table public.enquiries enable row level security;

-- Profiles policies
create policy "Users can view own profile" on public.profiles
  for select using (auth.uid() = id or public.is_admin());

create policy "Users can update own profile" on public.profiles
  for update using (auth.uid() = id or public.is_admin())
  with check (auth.uid() = id or public.is_admin());

-- Bookings policies
create policy "Users can view own bookings" on public.bookings
  for select using (auth.uid() = user_id or public.is_admin());

create policy "Authenticated users can insert own bookings" on public.bookings
  for insert with check (auth.uid() = user_id or user_id is null);

create policy "Admins can update bookings" on public.bookings
  for update using (public.is_admin());

-- Driver Vehicles policies
create policy "Drivers can view own vehicles" on public.driver_vehicles
  for select using (auth.uid() = user_id or public.is_admin());

create policy "Drivers can insert own vehicles" on public.driver_vehicles
  for insert with check (auth.uid() = user_id or user_id is null);

create policy "Drivers can update own vehicles" on public.driver_vehicles
  for update using (auth.uid() = user_id or public.is_admin());

-- Enquiries policies
create policy "Users can view own enquiries" on public.enquiries
  for select using (auth.uid() = user_id or public.is_admin());

create policy "Anyone can insert enquiries" on public.enquiries
  for insert with check (auth.uid() = user_id or user_id is null);

-- 9. Storage Bucket for Driver KYC & POD Documents (5 MB limit, images & PDF only)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'kyc-documents',
  'kyc-documents',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
on conflict (id) do update
  set file_size_limit = 5242880,
      allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

create policy "Authenticated users upload own KYC docs" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'kyc-documents' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "Users and admins read own KYC docs" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'kyc-documents'
    and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin())
  );

-- 10. Admin Promotion (run after creating admin user in Supabase Auth)
-- update public.profiles set role = 'admin' where email = 'parthkhowal222@gmail.com';
