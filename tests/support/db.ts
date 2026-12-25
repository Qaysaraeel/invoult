// Runs the real migrations on PGlite with the few Supabase objects they rely on.
import { PGlite, type Transaction } from '@electric-sql/pglite'
import { readdirSync, readFileSync } from 'node:fs'

const SUPABASE_STUB = `
  create role anon; create role authenticated; create role service_role bypassrls;
  create schema vault; create table vault.decrypted_secrets (name text, decrypted_secret text);
  create schema auth; create schema storage;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text unique, created_at timestamptz default now(), last_sign_in_at timestamptz);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets, name text, metadata jsonb);
  alter table storage.objects enable row level security;
  create function storage.foldername(name text) returns text[] language sql immutable as
    $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
  grant usage on schema public, auth, storage to anon, authenticated, service_role;
  grant all on storage.objects to anon, authenticated;
`

export async function createDb() {
  // Dates stay text, as in the real API.
  const db = new PGlite({ parsers: { 1082: (value: string) => value } })
  await db.exec(SUPABASE_STUB)
  for (const file of readdirSync('supabase/migrations').sort()) await db.exec(readFileSync(`supabase/migrations/${file}`, 'utf8'))
  return db
}

export async function createUser(db: PGlite, email: string) {
  const { rows } = await db.query<{ id: string }>(
    'insert into auth.users (email) values ($1) on conflict (email) do update set email = excluded.email returning id', [email])
  return rows[0]!.id
}

/** Runs one transaction the way the Supabase API does for a signed-in user, or for anon when userId is null. */
export function asUser<T>(db: PGlite, userId: string | null, run: (tx: Transaction) => Promise<T>, role = userId ? 'authenticated' : 'anon') {
  return db.transaction(async (tx) => {
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [userId ?? ''])
    await tx.exec(`set local role ${role}`)
    return run(tx)
  })
}
