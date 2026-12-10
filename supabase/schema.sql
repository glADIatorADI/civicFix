-- Optional: shared, anonymous "community pins" for duplicate detection and the public map.
-- Run this in the Supabase SQL editor, then set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.
create table if not exists public.pins (
  id          text primary key,              -- CivicFix case id, e.g. CF-1A2B3C4D5E
  category    text not null,
  title       text not null,
  lat         double precision not null,
  lon         double precision not null,
  status      text not null default 'open' check (status in ('open', 'resolved')),
  created_at  timestamptz not null default now()
);
create index if not exists pins_lat_lon on public.pins (lat, lon);
create index if not exists pins_created on public.pins (created_at desc);

-- Only the server (service role) talks to this table; block direct public access.
alter table public.pins enable row level security;
