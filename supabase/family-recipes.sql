-- Online saving for RecipeKeeper. Run this whole file once in the Supabase SQL Editor.
--
-- It only creates things inside its own "recipekeeper" schema, so it can share a project
-- with another app. That schema isn't part of the project's public API: only the
-- family-recipes function can reach it.
--
-- The last line returns your private family link. Anyone with the link can see and change
-- your family's recipes, so treat it like a password. Only a fingerprint of it is stored,
-- so it can't be looked up later. If it's lost, run just the last statement to get another
-- family link (a new, empty one that any device with your recipes can fill again).

create schema if not exists recipekeeper;
revoke all on schema recipekeeper from public;

create sequence if not exists recipekeeper.change_number;

create table if not exists recipekeeper.families (
  id uuid primary key default gen_random_uuid(),
  code_hash text not null unique,
  created_at timestamptz not null default now()
);

-- A deleted recipe keeps its last contents here, so a mistake can still be put right.
create table if not exists recipekeeper.recipes (
  family_id uuid not null references recipekeeper.families on delete cascade,
  id text not null,
  data jsonb not null,
  stamp text collate "C" not null,
  deleted boolean not null default false,
  change_number bigint not null default nextval('recipekeeper.change_number'),
  primary key (family_id, id)
);
create index if not exists recipes_by_change on recipekeeper.recipes (family_id, change_number);

create table if not exists recipekeeper.photos (
  family_id uuid not null references recipekeeper.families on delete cascade,
  id text not null,
  type text not null,
  bytes bytea not null,
  created_at timestamptz not null default now(),
  primary key (family_id, id)
);

alter table recipekeeper.families enable row level security;
alter table recipekeeper.recipes enable row level security;
alter table recipekeeper.photos enable row level security;

-- Makes a new family and returns its link.
with new_code as materialized (
  select string_agg(substr('0123456789ABCDEFGHJKMNPQRSTVWXYZ', 1 + get_byte(uuid_send(gen_random_uuid()), 0) % 32, 1), '') as code
  from generate_series(1, 16)
), saved as (
  insert into recipekeeper.families (code_hash)
  select encode(sha256(convert_to(code, 'UTF8')), 'hex') from new_code
)
select 'https://bigbossg13.github.io/RecipeKeeper/#/join/'
  || substr(code, 1, 4) || '-' || substr(code, 5, 4) || '-' || substr(code, 9, 4) || '-' || substr(code, 13, 4) as family_link
from new_code;
