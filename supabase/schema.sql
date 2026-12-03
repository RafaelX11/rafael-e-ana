/* Rafael & Ana: public reads, signed-in contributions, owner-only edits. */
create extension if not exists pgcrypto;

create table if not exists public.site_photos (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  moment_id text not null check (char_length(moment_id) between 1 and 120),
  file_path text not null unique,
  created_at timestamptz not null default now()
);
create table if not exists public.site_recados (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  created_at timestamptz not null default now()
);

alter table public.site_photos enable row level security;
alter table public.site_recados enable row level security;
grant select on public.site_photos, public.site_recados to anon, authenticated;
grant insert, update, delete on public.site_photos, public.site_recados to authenticated;

drop policy if exists "photos_public_read" on public.site_photos;
create policy "photos_public_read" on public.site_photos for select to anon, authenticated using (true);
drop policy if exists "photos_insert_own" on public.site_photos;
create policy "photos_insert_own" on public.site_photos for insert to authenticated
  with check (owner_id = (select auth.uid()) and file_path like (select auth.uid())::text || '/%');
drop policy if exists "photos_update_own" on public.site_photos;
create policy "photos_update_own" on public.site_photos for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()) and file_path like (select auth.uid())::text || '/%');
drop policy if exists "photos_delete_own" on public.site_photos;
create policy "photos_delete_own" on public.site_photos for delete to authenticated
  using (owner_id = (select auth.uid()));

drop policy if exists "notes_public_read" on public.site_recados;
create policy "notes_public_read" on public.site_recados for select to anon, authenticated using (true);
drop policy if exists "notes_insert_own" on public.site_recados;
create policy "notes_insert_own" on public.site_recados for insert to authenticated
  with check (owner_id = (select auth.uid()));
drop policy if exists "notes_update_own" on public.site_recados;
create policy "notes_update_own" on public.site_recados for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
drop policy if exists "notes_delete_own" on public.site_recados;
create policy "notes_delete_own" on public.site_recados for delete to authenticated
  using (owner_id = (select auth.uid()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('rafael-ana-photos', 'rafael-ana-photos', true, 5242880,
        array['image/jpeg','image/png','image/webp','image/gif'])
on conflict (id) do update set public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "couple_photos_public_read" on storage.objects;
create policy "couple_photos_public_read" on storage.objects for select to anon, authenticated
  using (bucket_id = 'rafael-ana-photos');
drop policy if exists "couple_photos_insert_own" on storage.objects;
create policy "couple_photos_insert_own" on storage.objects for insert to authenticated
  with check (bucket_id = 'rafael-ana-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "couple_photos_update_own" on storage.objects;
create policy "couple_photos_update_own" on storage.objects for update to authenticated
  using (bucket_id = 'rafael-ana-photos' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'rafael-ana-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "couple_photos_delete_own" on storage.objects;
create policy "couple_photos_delete_own" on storage.objects for delete to authenticated
  using (bucket_id = 'rafael-ana-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
