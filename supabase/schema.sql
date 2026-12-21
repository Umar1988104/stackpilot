-- StackPilot backend schema for Supabase. Run it once in the SQL editor.
-- Roles: member (default), partner, admin. Anything an admin can do needs a two-step (aal2) session.
-- Safe to re-run on an empty project only.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role text not null default 'member' check (role in ('member', 'partner', 'admin')),
  display_name text check (char_length(display_name) <= 40),
  avatar_color int not null default 0 check (avatar_color between 0 and 5),
  created_at timestamptz not null default now()
);

-- ---------- helpers ----------
create function public.my_role() returns text language sql stable security definer set search_path = public as
$$ select role from public.profiles where id = auth.uid() $$;

-- Admin means: the profile says admin AND this session passed the second step (aal2).
create function public.is_admin() returns boolean language sql stable security definer set search_path = public as
$$ select coalesce((select role = 'admin' from public.profiles where id = auth.uid()), false)
          and coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2' $$;

-- A partner may describe a tool, but may never set trust information. Only https links are allowed.
create function public.valid_listing(d jsonb) returns boolean language sql immutable as
$$ select jsonb_typeof(d) = 'object'
      and (d ->> 'id') ~ '^[a-z0-9-]{2,40}$'
      and (d ->> 'url') ~ '^https://[^\s<>"'']+$'
      and char_length(coalesce(d ->> 'name', '')) between 2 and 60
      and char_length(coalesce(d ->> 'description', '')) between 10 and 300
      and (d ->> 'category') in ('design','writing','coding','presentations','video-audio','research','data-automation','hosting')
      and not (d ?| array['trustScore','trustBreakdown','claims','status','lastVerified','dataSafety','notFound'])
      and pg_column_size(d) < 20000 $$;

-- New sign-ups get a member profile automatically.
create function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as
$$ begin insert into public.profiles (id) values (new.id); return new; end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- ---------- tables ----------
create table public.tools (
  id text primary key check (id ~ '^[a-z0-9-]{2,40}$'),
  data jsonb not null,
  status text not null default 'published' check (status in ('published', 'hidden')),
  owner_id uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);

create table public.tool_submissions (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  tool_id text,
  data jsonb not null check (public.valid_listing(data)),
  status text not null default 'pending' check (status in ('pending', 'changes_requested', 'approved', 'rejected')),
  admin_note text check (char_length(admin_note) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.saved_stacks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  goal_text text not null check (char_length(goal_text) between 1 and 300),
  budget int check (budget between 0 and 100000),
  created_at timestamptz not null default now()
);

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  tool_id text not null,
  stars int not null check (stars between 1 and 5),
  body text check (char_length(body) <= 1000),
  status text not null default 'visible' check (status in ('visible', 'hidden')),
  created_at timestamptz not null default now(),
  unique (user_id, tool_id)
);

create table public.audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor uuid,
  action text not null,
  target text,
  detail jsonb
);

-- ---------- guards (triggers) ----------
create function public.guard_profile() returns trigger language plpgsql as
$$ begin
  new.id := old.id;
  if new.role is distinct from old.role and not public.is_admin() then
    raise exception 'only an admin can change a role' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger profile_guard before update on public.profiles for each row execute function public.guard_profile();

create function public.guard_submission() returns trigger language plpgsql as
$$ begin
  if not public.is_admin() then
    new.partner_id := old.partner_id; new.tool_id := old.tool_id; new.admin_note := old.admin_note;
    if new.status <> 'pending' then raise exception 'only an admin can change the status' using errcode = '42501'; end if;
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger submission_guard before update on public.tool_submissions for each row execute function public.guard_submission();

create function public.limit_submissions() returns trigger language plpgsql as
$$ begin
  if (select count(*) from public.tool_submissions where partner_id = new.partner_id and status in ('pending', 'changes_requested')) >= 10 then
    raise exception 'too many open submissions' using errcode = '54000';
  end if;
  return new;
end $$;
create trigger submission_limit before insert on public.tool_submissions for each row execute function public.limit_submissions();

create function public.limit_stacks() returns trigger language plpgsql as
$$ begin
  if (select count(*) from public.saved_stacks where user_id = new.user_id) >= 50 then
    raise exception 'too many saved stacks' using errcode = '54000';
  end if;
  return new;
end $$;
create trigger stacks_limit before insert on public.saved_stacks for each row execute function public.limit_stacks();

create function public.guard_review() returns trigger language plpgsql as
$$ begin
  if not public.is_admin() then new.status := old.status; end if;
  new.user_id := old.user_id; new.tool_id := old.tool_id;
  return new;
end $$;
create trigger review_guard before update on public.reviews for each row execute function public.guard_review();

-- ---------- audit trail ----------
create function public.audit() returns trigger language plpgsql security definer set search_path = public as
$$ begin
  insert into public.audit_log (actor, action, target, detail) values (
    auth.uid(), tg_table_name || ' ' || lower(tg_op), coalesce(to_jsonb(new) ->> 'id', to_jsonb(old) ->> 'id'),
    case when tg_op = 'UPDATE' then jsonb_build_object('before', to_jsonb(old) - 'data', 'after', to_jsonb(new) - 'data') end);
  return null;
end $$;
create trigger audit_tools after insert or update or delete on public.tools for each row execute function public.audit();
create trigger audit_submissions after update on public.tool_submissions for each row when (old.status is distinct from new.status) execute function public.audit();
create trigger audit_roles after update on public.profiles for each row when (old.role is distinct from new.role) execute function public.audit();
create trigger audit_reviews after update on public.reviews for each row when (old.status is distinct from new.status) execute function public.audit();

-- ---------- admin action: review a submission (and publish it when approved) ----------
create function public.review_submission(p_id uuid, p_status text, p_note text default null) returns void
language plpgsql security definer set search_path = public as
$$ declare s public.tool_submissions; tid text;
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  if p_status not in ('approved', 'rejected', 'changes_requested') then raise exception 'bad status'; end if;
  select * into s from public.tool_submissions where id = p_id for update;
  if not found then raise exception 'no such submission'; end if;
  tid := coalesce(s.tool_id, s.data ->> 'id');
  if p_status = 'approved' then
    if s.tool_id is null and exists (select 1 from public.tools where id = tid) then raise exception 'a tool with this id already exists'; end if;
    if s.tool_id is not null and not exists (select 1 from public.tools where id = tid and owner_id = s.partner_id) then raise exception 'submitter does not own this listing'; end if;
    insert into public.tools (id, data, owner_id, status) values (tid, s.data || jsonb_build_object('id', tid), s.partner_id, 'published')
      on conflict (id) do update set data = excluded.data, updated_at = now();
  end if;
  update public.tool_submissions set status = p_status, admin_note = p_note where id = p_id;
end $$;

-- ---------- row-level security ----------
alter table public.profiles enable row level security;
alter table public.tools enable row level security;
alter table public.tool_submissions enable row level security;
alter table public.saved_stacks enable row level security;
alter table public.reviews enable row level security;
alter table public.audit_log enable row level security;

create policy profiles_select on public.profiles for select to authenticated using (id = (select auth.uid()) or public.is_admin());
create policy profiles_update on public.profiles for update to authenticated using (id = (select auth.uid()) or public.is_admin()) with check (id = (select auth.uid()) or public.is_admin());

create policy tools_read on public.tools for select to anon, authenticated using (status = 'published' or public.is_admin());
create policy tools_admin on public.tools for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy subs_select on public.tool_submissions for select to authenticated using (partner_id = (select auth.uid()) or public.is_admin());
create policy subs_insert on public.tool_submissions for insert to authenticated with check (
  public.my_role() = 'partner' and partner_id = (select auth.uid()) and status = 'pending'
  and (tool_id is null or exists (select 1 from public.tools t where t.id = tool_id and t.owner_id = (select auth.uid()))));
create policy subs_update on public.tool_submissions for update to authenticated
  using ((partner_id = (select auth.uid()) and status in ('pending', 'changes_requested')) or public.is_admin())
  with check (partner_id = (select auth.uid()) or public.is_admin());
create policy subs_delete on public.tool_submissions for delete to authenticated
  using ((partner_id = (select auth.uid()) and status in ('pending', 'changes_requested')) or public.is_admin());

create policy stacks_own on public.saved_stacks for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy reviews_read on public.reviews for select to anon, authenticated using (status = 'visible' or user_id = (select auth.uid()) or public.is_admin());
create policy reviews_insert on public.reviews for insert to authenticated with check (
  user_id = (select auth.uid()) and status = 'visible'
  and not exists (select 1 from public.tools t where t.id = tool_id and t.owner_id = (select auth.uid())));
create policy reviews_update on public.reviews for update to authenticated using (user_id = (select auth.uid()) or public.is_admin()) with check (user_id = (select auth.uid()) or public.is_admin());
create policy reviews_delete on public.reviews for delete to authenticated using (user_id = (select auth.uid()) or public.is_admin());

create policy audit_admin on public.audit_log for select to authenticated using (public.is_admin());

-- ---------- grants: least privilege, on top of the policies ----------
revoke all on all tables in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
grant usage on schema public to anon, authenticated;
grant select on public.tools, public.reviews to anon;
grant select on public.tools, public.audit_log to authenticated;
grant insert, update, delete on public.tools to authenticated;
grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.tool_submissions, public.reviews to authenticated;
grant select, insert, update, delete on public.saved_stacks to authenticated;
grant execute on function public.review_submission(uuid, text, text) to authenticated;
grant execute on function public.is_admin(), public.my_role() to anon, authenticated;
grant execute on function public.valid_listing(jsonb) to authenticated;   -- used by a CHECK constraint, runs as the caller
