-- Gooby: owner-only test email gate; never opens bulk or marketing mail.
create function public.gooby_email_test_authorize(p_user uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 if p_user is null or not exists (
   select 1 from public.staff_members s where s.user_id=p_user and s.role='owner'
 ) then
   raise exception 'Yalnızca mağaza sahibi test e-postası gönderebilir.';
 end if;
 perform private.throttle(p_user,'email.test',3);
end $$;
revoke all on function public.gooby_email_test_authorize(uuid) from public,anon,authenticated;
grant execute on function public.gooby_email_test_authorize(uuid) to service_role;
