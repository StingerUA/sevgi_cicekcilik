-- Defense in depth: only the trusted service role may access banner rows.
alter table private.gooby_banners enable row level security;
