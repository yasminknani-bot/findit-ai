-- FindIt AI: one table per collection in app/js/store.js.
-- Apply with: node server/migrate.mjs   (reads DATABASE_URL from server/.env)
-- Safe to run again: every statement is "if not exists".
-- Ids are text because store.js makes its own ids (r-..., m-...); users.id is the
-- Neon Auth user id (neon_auth."user".id) as text.

create table if not exists users (
  id            text primary key,
  email         text not null unique,
  display_name  text not null,
  role          text not null default 'student' check (role in ('student', 'campus_office')),
  demo          boolean not null default false,
  created_at    timestamptz not null default now()
);

create table if not exists reports (
  id               text primary key,
  owner_id         text not null references users(id) on delete cascade,
  type             text not null check (type in ('lost', 'found')),
  status           text not null check (status in ('lost', 'found', 'possible_match', 'verifying', 'suspended', 'returned', 'closed')),
  category         text not null,
  color            text not null,
  brand            text not null default '',
  title            text not null,
  description      text not null default '',
  building_id      text not null,
  location_detail  text not null default '',
  date             date not null,
  photo            text,              -- downscaled JPEG data URL
  created_at       timestamptz not null,
  updated_at       timestamptz not null,
  returned_at      timestamptz
);
create index if not exists reports_owner_idx on reports(owner_id);

-- Secret identifying marks: never sent to anyone but the report owner.
create table if not exists secrets (
  report_id     text primary key references reports(id) on delete cascade,
  secret_marks  text not null
);

create table if not exists matches (
  id          text primary key,
  lost_id     text not null references reports(id) on delete cascade,
  found_id    text not null references reports(id) on delete cascade,
  score       integer not null,
  breakdown   jsonb not null,
  status      text not null check (status in ('possible', 'claimed', 'more_info', 'suspended', 'approved', 'rejected', 'returned', 'closed')),
  handoff     jsonb,                   -- { spotId, date, time, by, status, agreedAt }
  confirmed   jsonb,                   -- { owner: iso, finder: iso }
  rejections  integer not null default 0,
  final       boolean not null default false,
  created_at  timestamptz not null,
  unique (lost_id, found_id)
);

create table if not exists claims (
  id           text primary key,
  match_id     text not null references matches(id) on delete cascade,
  claimant_id  text not null references users(id) on delete cascade,
  details      text not null,
  status       text not null check (status in ('pending', 'approved', 'rejected')),
  extra        boolean not null default false,
  created_at   timestamptz not null,
  reviewed_at  timestamptz
);
create index if not exists claims_match_idx on claims(match_id);

create table if not exists notifications (
  id          text primary key,
  user_id     text not null references users(id) on delete cascade,
  kind        text not null,
  ref_id      text,                    -- a report, match or found-report id, depending on kind
  text        text not null,
  created_at  timestamptz not null,
  read_at     timestamptz
);
create index if not exists notifications_user_idx on notifications(user_id);
