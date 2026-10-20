-- Run once in the NEW Gooby project's SQL Editor, after the owner's verified
-- email/password signup. Replace the email below; never run in City Guide.
do $$
declare owner_id uuid;
begin
 select id into owner_id from auth.users
 where lower(email)=lower('REPLACE_WITH_OWNER_EMAIL') and email_confirmed_at is not null;
 if owner_id is null then raise exception 'Register and confirm the owner email first'; end if;
 if exists(select 1 from public.staff_members where role='owner') then
  raise exception 'An owner already exists; review membership changes explicitly';
 end if;
 insert into public.staff_members(user_id,role) values(owner_id,'owner');
end $$;
