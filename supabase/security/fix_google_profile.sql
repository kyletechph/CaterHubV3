-- Run once in Supabase → SQL Editor. Needed for "Continue with Google".
-- A Google sign-up has no role or phone yet. After the phone code is verified, the app calls this
-- function to save the chosen role and the verified phone. It works only once per account and only for Google accounts.
create table if not exists public.profile_completions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  completed_at timestamptz not null default now()
);
alter table public.profile_completions enable row level security; -- no policies: the app cannot touch it directly

create or replace function public.complete_google_profile(p_role text) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); au auth.users%rowtype; rn text; rid bigint; ph text;
begin
  if uid is null then raise exception 'not signed in'; end if;
  select * into au from auth.users where id = uid;
  if au.phone_confirmed_at is null or coalesce(au.phone, '') = '' then raise exception 'phone not verified'; end if;
  if coalesce(au.raw_app_meta_data->>'provider', '') <> 'google' then raise exception 'not a Google sign-up'; end if;
  if exists (select 1 from profile_completions where user_id = uid) then raise exception 'profile already completed'; end if;
  rn := case p_role when 'Caterer Owner' then 'Caterer Owner' else 'Customer' end; -- Admin can never be self-assigned
  select role_id into rid from roles where role_name = rn;
  ph := '0' || right(au.phone, 10); -- 639xxxxxxxxx -> 09xxxxxxxxx
  update users set role_id = rid, phone = ph where user_id = uid;
  if rn = 'Customer' then
    insert into customers (user_id, name, email, phone)
      select user_id, name, email, phone from users where user_id = uid
      on conflict (user_id) do update set phone = excluded.phone;
  else
    delete from customers where user_id = uid;
  end if;
  insert into profile_completions (user_id) values (uid);
end $$;
revoke all on function public.complete_google_profile(text) from public;
grant execute on function public.complete_google_profile(text) to authenticated;

-- Make the API (PostgREST) see the new function right away, no restart needed
notify pgrst, 'reload schema';
