# Proves the security rules against a real Postgres. Needs: a local Postgres, psycopg2. Stubs the parts Supabase provides.
import json, subprocess, sys, uuid, psycopg2
STUB = """
drop schema if exists public cascade; create schema public; drop schema if exists auth cascade; create schema auth;
do $$ begin
  if not exists (select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
end $$;
create table auth.users (id uuid primary key default gen_random_uuid(), email text);
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
create function auth.uid() returns uuid language sql stable as $$ select nullif(auth.jwt() ->> 'sub', '')::uuid $$;
grant usage on schema auth to anon, authenticated; grant execute on all functions in schema auth to anon, authenticated;
grant usage on schema public to anon, authenticated;
"""
con = psycopg2.connect(dbname="sbtest", host="/var/run/postgresql"); con.autocommit = True; cur = con.cursor()
cur.execute(STUB); cur.execute(open("schema.sql").read())
U = {}
for n in ["member", "partner", "partner2", "admin", "member2"]:
    cur.execute("insert into auth.users(email) values (%s) returning id", (n + "@x.test",)); U[n] = cur.fetchone()[0]
cur.execute("set session_replication_role = replica")  # seed fixtures without triggers
cur.execute("update public.profiles set role='partner' where id in (%s,%s)", (U["partner"], U["partner2"]))
cur.execute("update public.profiles set role='admin' where id=%s", (U["admin"],))
cur.execute("insert into public.tools(id,data) values ('canva','{\"name\":\"Canva\"}')"); cur.execute("set session_replication_role = origin")
LIST = {"id": "acme-pad", "name": "AcmePad", "description": "A tiny notepad for teams.", "url": "https://acme.example/pad", "category": "writing"}
passed = failed = 0
def run(label, who, sql, args=(), expect="ok", aal="aal1", rows=None):
    """expect: 'ok' | 'deny' (error or zero rows affected/visible)"""
    global passed, failed
    cur.execute("begin")
    role = "anon" if who == "anon" else "authenticated"
    claims = {} if who == "anon" else {"sub": str(U[who]), "role": "authenticated", "aal": aal}
    cur.execute("select set_config('request.jwt.claims', %s, true)", (json.dumps(claims),)); cur.execute("set local role " + role)
    try:
        cur.execute(sql, args); n = cur.rowcount if cur.description is None else len(cur.fetchall()); err = None
    except Exception as e: n, err = 0, str(e).splitlines()[0]
    cur.execute("rollback")
    got = "ok" if (err is None and n > 0) else "deny"
    good = got == expect and (rows is None or n == rows)
    passed += good; failed += (not good)
    print(("PASS " if good else "FAIL ") + label + ("" if good else f"   [expected {expect}, got {got}, rows={n}, err={err}]"))
sub = lambda who, tid=None: ("insert into public.tool_submissions(data,tool_id) values (%s::jsonb,%s)", (json.dumps(LIST), tid))

print("--- guest (anon) ---")
run("guest can read published tools", "anon", "select * from public.tools", expect="ok")
run("guest cannot read profiles", "anon", "select * from public.profiles", expect="deny")
run("guest cannot read audit log", "anon", "select * from public.audit_log", expect="deny")
run("guest cannot write tools", "anon", "insert into public.tools(id,data) values ('evil','{}')", expect="deny")
run("guest cannot read submissions", "anon", "select * from public.tool_submissions", expect="deny")
run("guest cannot call review_submission", "anon", "select public.review_submission(gen_random_uuid(),'approved')", expect="deny")
print("--- member ---")
run("member reads own profile only", "member", "select * from public.profiles", expect="ok", rows=1)
run("member cannot make themselves admin", "member", "update public.profiles set role='admin' where id=auth.uid()", expect="deny")
run("member cannot make themselves partner", "member", "update public.profiles set role='partner' where id=auth.uid()", expect="deny")
run("member can rename themselves", "member", "update public.profiles set display_name='Aarav' where id=auth.uid()", expect="ok")
run("member can save a stack", "member", "insert into public.saved_stacks(name,goal_text) values ('s','website')", expect="ok")
run("member cannot save a stack for someone else", "member", "insert into public.saved_stacks(user_id,name,goal_text) values (%s,'s','x')", (str(U["member2"]),), expect="deny")
run("member cannot submit a tool", "member", *sub("member"), expect="deny")
run("member cannot write tools", "member", "update public.tools set data='{}'", expect="deny")
run("member cannot read audit log", "member", "select * from public.audit_log", expect="deny")
run("member can write a review", "member", "insert into public.reviews(tool_id,stars,body) values ('canva',4,'good')", expect="ok")
run("member cannot review as someone else", "member", "insert into public.reviews(user_id,tool_id,stars) values (%s,'canva',5)", (str(U["member2"]),), expect="deny")
run("member cannot reach admin function", "member", "select public.review_submission(gen_random_uuid(),'approved')", expect="deny")
print("--- partner ---")
run("partner can submit a new tool", "partner", *sub("partner"), expect="ok")
run("partner cannot submit javascript: link", "partner", "insert into public.tool_submissions(data) values (%s::jsonb)", (json.dumps({**LIST, "url": "javascript:alert(1)"}),), expect="deny")
run("partner cannot submit http (not https) link", "partner", "insert into public.tool_submissions(data) values (%s::jsonb)", (json.dumps({**LIST, "url": "http://acme.example"}),), expect="deny")
run("partner cannot set a trust score", "partner", "insert into public.tool_submissions(data) values (%s::jsonb)", (json.dumps({**LIST, "trustScore": 99}),), expect="deny")
run("partner cannot set verified status", "partner", "insert into public.tool_submissions(data) values (%s::jsonb)", (json.dumps({**LIST, "status": "verified"}),), expect="deny")
run("partner cannot publish straight to tools", "partner", "insert into public.tools(id,data) values ('acme-pad','{}')", expect="deny")
run("partner cannot update someone else's listing", "partner", *sub("partner", "canva"), expect="deny")
run("partner cannot call review_submission", "partner", "select public.review_submission(gen_random_uuid(),'approved')", expect="deny")
run("partner cannot read audit log", "partner", "select * from public.audit_log", expect="deny")
run("partner cannot become admin", "partner", "update public.profiles set role='admin' where id=auth.uid()", expect="deny")

# a pending submission by partner, used for the next tests
cur.execute("insert into public.tool_submissions(partner_id,data) values (%s,%s::jsonb) returning id", (U["partner"], json.dumps(LIST))); SID = cur.fetchone()[0]
run("partner sees own submission", "partner", "select * from public.tool_submissions", expect="ok", rows=1)
run("another partner cannot see it", "partner2", "select * from public.tool_submissions", expect="deny")
run("partner cannot approve own submission", "partner", "update public.tool_submissions set status='approved' where id=%s", (SID,), expect="deny")
run("partner cannot edit admin note", "partner", "update public.tool_submissions set admin_note='fine' where id=%s returning 1", (SID,), expect="ok")  # silently ignored by guard
cur.execute("select admin_note from public.tool_submissions where id=%s", (SID,)); print(("PASS" if cur.fetchone()[0] is None else "FAIL") + " admin_note unchanged after partner tried to set it")
run("partner can edit own pending submission", "partner", "update public.tool_submissions set data = data || '{\"description\":\"A tiny notepad for small teams.\"}' where id=%s", (SID,), expect="ok")
print("--- admin ---")
run("admin WITHOUT second step cannot read audit log", "admin", "select * from public.audit_log", expect="deny", aal="aal1")
run("admin WITHOUT second step cannot write tools", "admin", "insert into public.tools(id,data) values ('x1','{}')", expect="deny", aal="aal1")
run("admin WITHOUT second step cannot approve", "admin", "select public.review_submission(%s,'approved')", (SID,), expect="deny", aal="aal1")
run("admin WITH second step can see all submissions", "admin", "select * from public.tool_submissions", expect="ok", aal="aal2")
run("admin WITH second step can change a role", "admin", "update public.profiles set role='partner' where id=%s", (U["member2"],), expect="ok", aal="aal2")
run("admin WITH second step can approve (publishes)", "admin", "select public.review_submission(%s,'approved','ok')", (SID,), expect="ok", aal="aal2")
# apply approval for real, then check the result and the audit trail
cur.execute("begin"); cur.execute("select set_config('request.jwt.claims', %s, true)", (json.dumps({"sub": str(U["admin"]), "aal": "aal2"}),)); cur.execute("set local role authenticated")
cur.execute("select public.review_submission(%s,'approved','ok')", (SID,)); cur.execute("commit"); cur.execute("reset role")
cur.execute("select owner_id, status from public.tools where id='acme-pad'"); r = cur.fetchone(); ok = r and str(r[0]) == str(U["partner"]) and r[1] == "published"
print(("PASS" if ok else "FAIL") + " approved listing is published and owned by the partner"); passed += bool(ok); failed += (not ok)
cur.execute("select action from public.audit_log order by id"); acts = [a[0] for a in cur.fetchall()]; ok = any("tools insert" in a for a in acts) and any("tool_submissions update" in a for a in acts)
print(("PASS" if ok else "FAIL") + " audit log recorded the approval: " + str(acts)); passed += bool(ok); failed += (not ok)
run("guest can now see the new public tool", "anon", "select * from public.tools where id='acme-pad'", expect="ok")
run("partner can submit an update to their OWN listing", "partner", *sub("partner", "acme-pad"), expect="ok")
run("partner cannot review their own tool", "partner", "insert into public.reviews(tool_id,stars) values ('acme-pad',5)", expect="deny")
run("member can review it", "member", "insert into public.reviews(tool_id,stars) values ('acme-pad',5)", expect="ok")
print(f"\n{passed} passed, {failed} failed"); sys.exit(1 if failed else 0)
