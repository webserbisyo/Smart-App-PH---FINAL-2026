-- T168: the public Starter plan page lives at /plans, so no shop may take "plans" (or "pricing", the word
-- people type for it) as its link. Data only: reserved_slugs already has its RLS, grants and policies
-- (20261117100000_platform_core.sql).
insert into public.reserved_slugs (slug) values ('plans'), ('pricing')
on conflict (slug) do nothing;
