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

alter table public.profiles add column if not exists phone_verified boolean not null default false;
alter table public.profiles add column if not exists pan_number text;
alter table public.profiles add column if not exists billing_address text;
alter table public.profiles add column if not exists billing_city text;
alter table public.profiles add column if not exists billing_state text;
alter table public.profiles add column if not exists billing_pincode text;
alter table public.profiles add column if not exists default_gst_mode text not null default 'rcm_5' check (default_gst_mode in ('rcm_5', 'fcm_12', 'unregistered'));
alter table public.profiles add column if not exists whatsapp_opt_in boolean not null default true;
alter table public.profiles add column if not exists email_opt_in boolean not null default true;
alter table public.profiles add column if not exists admin_notes text;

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
  source text not null default 'booking_form',
  quote_breakdown jsonb,
  quote_expires_at timestamptz,
  assigned_vehicle_id uuid,
  assigned_vehicle_number text,
  assigned_driver_name text,
  assigned_driver_phone text,
  lr_number text,
  eway_bill_number text,
  lr_doc_url text,
  pod_doc_url text,
  invoice_number text,
  invoice_doc_url text,
  cancellation_reason text,
  quoted_at timestamptz,
  dispatched_at timestamptz,
  delivered_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_bookings_user_id on public.bookings(user_id);
create index if not exists idx_bookings_phone on public.bookings(phone);
create index if not exists idx_bookings_status on public.bookings(status);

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
  fitness_doc_url text,
  permit_doc_url text,
  puc_doc_url text,
  permit_expiry date,
  fitness_expiry date,
  insurance_expiry date,
  puc_expiry date,
  emergency_contact text,
  verification_status text not null default 'pending' check (verification_status in ('pending', 'verified', 'rejected')),
  rejection_reason text,
  verified_by uuid references auth.users(id) on delete set null,
  verified_at timestamptz,
  is_available boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'bookings_assigned_vehicle_fkey') then
    alter table public.bookings
      add constraint bookings_assigned_vehicle_fkey
      foreign key (assigned_vehicle_id) references public.driver_vehicles(id) on delete set null;
  end if;
end $$;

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

-- 4b. Saved Pickup / Drop Addresses Book
create table if not exists public.saved_addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  label text not null,
  address_type text not null default 'both' check (address_type in ('pickup', 'drop', 'both')),
  address_line text not null,
  city text not null,
  state text not null,
  pincode text,
  contact_name text,
  contact_phone text,
  is_default_pickup boolean not null default false,
  is_default_drop boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_saved_addresses_user_id on public.saved_addresses(user_id);

-- 4c. Booking Events (Live Tracking Timeline)
create table if not exists public.booking_events (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  event_type text not null,
  title text not null,
  description text,
  location text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_booking_events_booking_id on public.booking_events(booking_id);

-- 4d. Corridors & Rate Cards
create table if not exists public.corridors (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  from_city text not null,
  to_city text not null,
  state text,
  distance_km integer not null default 300,
  transit_time text not null,
  status text not null default 'published' check (status in ('published', 'draft')),
  sitemap_status boolean not null default true,
  config jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_corridors_status on public.corridors(status);

-- 4e. Payments Ledger & GST Invoices & Admin Audit Logs
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  provider text not null check (provider in ('razorpay', 'cash', 'upi_direct', 'neft', 'rtgs')),
  payment_type text not null default 'advance' check (payment_type in ('advance', 'balance', 'full', 'refund')),
  amount_inr numeric(12, 2) not null check (amount_inr >= 0),
  status text not null default 'pending' check (status in ('pending', 'captured', 'failed', 'refunded')),
  razorpay_order_id text,
  razorpay_payment_id text unique,
  utr_reference text,
  notes text,
  recorded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_payments_booking_id on public.payments(booking_id);

create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  invoice_number text unique not null,
  sac_code text not null default '996511',
  taxable_amount_inr numeric(12, 2) not null,
  cgst_inr numeric(12, 2) not null default 0,
  sgst_inr numeric(12, 2) not null default 0,
  igst_inr numeric(12, 2) not null default 0,
  total_inr numeric(12, 2) not null,
  gst_mode text not null default 'rcm_5',
  customer_gstin text,
  pdf_storage_path text,
  issued_at timestamptz not null default now()
);

create index if not exists idx_invoices_booking_id on public.invoices(booking_id);

create table if not exists public.admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid references auth.users(id) on delete set null,
  admin_email text,
  entity_type text not null,
  entity_id text not null,
  action text not null,
  before_data jsonb,
  after_data jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_admin_audit_logs_entity on public.admin_audit_logs(entity_type, entity_id);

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

-- 7a. Auto-sync phone_verified and claim guest records when auth.users verifies email/phone
create or replace function public.handle_auth_user_verified()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if (new.phone_confirmed_at is not null and old.phone_confirmed_at is null)
     or (new.email_confirmed_at is not null and old.email_confirmed_at is null) then
    update public.profiles
    set phone = coalesce(new.phone, public.profiles.phone),
        email = coalesce(new.email, public.profiles.email),
        phone_verified = case when new.phone_confirmed_at is not null then true else public.profiles.phone_verified end,
        updated_at = now()
    where id = new.id;

    perform public.claim_guest_records(new.id, new.phone, new.email);
  end if;
  return new;
end;
$$;

drop trigger if exists on_auth_user_verified on auth.users;
create trigger on_auth_user_verified
  after update on auth.users
  for each row execute procedure public.handle_auth_user_verified();

-- 7b. Prevent non-admin users from self-elevating their role in public.profiles
create or replace function public.prevent_profile_role_escalation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (
    new.role is distinct from old.role
    or new.phone_verified is distinct from old.phone_verified
    or new.admin_notes is distinct from old.admin_notes
  ) then
    if coalesce(current_setting('role', true), '') <> 'service_role' and not public.is_admin() then
      raise exception 'Only administrators may change account roles or verification flags.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_prevent_profile_role_escalation on public.profiles;
create trigger trg_prevent_profile_role_escalation
  before update on public.profiles
  for each row execute procedure public.prevent_profile_role_escalation();

create or replace function public.prevent_vehicle_verification_tampering()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (
    new.verification_status is distinct from old.verification_status
    or new.rejection_reason is distinct from old.rejection_reason
    or new.verified_by is distinct from old.verified_by
    or new.verified_at is distinct from old.verified_at
  ) then
    if coalesce(current_setting('role', true), '') <> 'service_role' and not public.is_admin() then
      raise exception 'Only administrators may modify vehicle verification status.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_prevent_vehicle_verification_tampering on public.driver_vehicles;
create trigger trg_prevent_vehicle_verification_tampering
  before update on public.driver_vehicles
  for each row execute procedure public.prevent_vehicle_verification_tampering();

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
create policy "Users and assigned drivers can view bookings" on public.bookings
  for select using (
    auth.uid() = user_id
    or public.is_admin()
    or exists (
      select 1 from public.driver_vehicles dv
      where dv.id = bookings.assigned_vehicle_id and dv.user_id = auth.uid()
    )
  );

create policy "Authenticated users can insert own bookings" on public.bookings
  for insert to authenticated
  with check (auth.uid() = user_id);

create policy "Admins can update bookings" on public.bookings
  for update using (public.is_admin());

-- Driver Vehicles policies
create policy "Drivers can view own vehicles" on public.driver_vehicles
  for select using (auth.uid() = user_id or public.is_admin());

create policy "Drivers can insert own vehicles" on public.driver_vehicles
  for insert to authenticated
  with check (auth.uid() = user_id);

create policy "Drivers can update own vehicles" on public.driver_vehicles
  for update using (auth.uid() = user_id or public.is_admin());

-- Enquiries policies
create policy "Users can view own enquiries" on public.enquiries
  for select using (auth.uid() = user_id or public.is_admin());

create policy "Authenticated users can insert own enquiries" on public.enquiries
  for insert to authenticated
  with check (auth.uid() = user_id);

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

-- Additional RLS for saved addresses, booking events, corridors, payments, invoices & audit logs
alter table public.saved_addresses enable row level security;
create policy "Users manage own saved addresses" on public.saved_addresses
  for all to authenticated
  using (auth.uid() = user_id or public.is_admin())
  with check (auth.uid() = user_id or public.is_admin());

alter table public.booking_events enable row level security;
create policy "Booking participants view events" on public.booking_events
  for select to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.bookings b
      left join public.driver_vehicles dv on dv.id = b.assigned_vehicle_id
      where b.id = booking_events.booking_id
        and (b.user_id = auth.uid() or dv.user_id = auth.uid())
    )
  );

alter table public.corridors enable row level security;
create policy "Public reads published corridors" on public.corridors
  for select using (status = 'published' or public.is_admin());
create policy "Admins manage corridors" on public.corridors
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

alter table public.payments enable row level security;
create policy "Users view own booking payments" on public.payments
  for select to authenticated
  using (
    public.is_admin()
    or exists (select 1 from public.bookings b where b.id = payments.booking_id and b.user_id = auth.uid())
  );

alter table public.invoices enable row level security;
create policy "Users view own invoices" on public.invoices
  for select to authenticated
  using (
    public.is_admin()
    or exists (select 1 from public.bookings b where b.id = invoices.booking_id and b.user_id = auth.uid())
  );

alter table public.admin_audit_logs enable row level security;
create policy "Admins read audit logs" on public.admin_audit_logs
  for select to authenticated using (public.is_admin());

-- Private Storage Bucket for Trip Documents (LR, POD, Invoices)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'trip-documents',
  'trip-documents',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
on conflict (id) do update
  set file_size_limit = 5242880,
      allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

create policy "Authenticated upload own or admin trip docs" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'trip-documents'
    and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin())
  );

create policy "Admins and folder owners read trip docs" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'trip-documents'
    and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin())
  );

-- 10. Admin Promotion (run after creating admin user in Supabase Auth)
-- update public.profiles set role = 'admin' where email = '<ADMIN_EMAIL>';
