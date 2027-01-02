import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createInterface } from "node:readline";
import { after, before, test } from "node:test";
import { PrismaClient } from "@prisma/client";

const url = new URL(process.env.DATABASE_URL);
assert.ok(["localhost", "127.0.0.1", "[::1]"].includes(url.hostname), "로컬 PostgreSQL만 사용하세요.");
const schema = "branch_test_" + randomUUID().replaceAll("-", "");
url.searchParams.set("schema", schema);
const env = { ...process.env, EMAIL_SIGNUP_ENABLED: "true", ADMIN_PASSWORD: randomUUID(), DATABASE_URL: url.href };
const db = new PrismaClient({ datasourceUrl: url.href });
let server;
let origin;

before(async () => {
  execFileSync("node_modules/.bin/prisma", ["migrate", "deploy"], { env });
  const [row] = await db.$queryRaw`SELECT current_schema() AS name`;
  assert.equal(row.name, schema);

  server = spawn("node_modules/.bin/next", ["start", "-H", "127.0.0.1", "-p", "0"], {
    env, stdio: ["ignore", "pipe", "inherit"],
  });
  const timer = setTimeout(() => server.kill(), 30000);
  try {
    for await (const line of createInterface({ input: server.stdout })) {
      origin ||= line.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
      if (line.includes("Ready")) break;
    }
    assert.ok(origin && server.exitCode === null, "Next.js 시작 실패");
  } finally {
    clearTimeout(timer);
  }
});

after(async () => {
  if (server?.kill()) await once(server, "exit");
  try {
    await db.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
  } finally {
    await db.$disconnect();
  }
});

const post = {
  title: "테스트 글", summary: "요약", category: "산문",
  content: "![풍경](/hills.svg)",
};

test("초안과 예약 글은 목록에서 제외하고 직접 접근하면 404를 반환한다", async () => {
  await db.post.createMany({ data: [
    { ...post, slug: "draft" },
    { ...post, slug: "scheduled", publishedAt: new Date(Date.now() + 86400000) },
  ] });
  const html = await (await fetch(origin)).text();
  assert.match(html, /아직 발행한 글이 없습니다/);
  for (const slug of ["draft", "scheduled", "missing"]) {
    assert.ok(!html.includes("/posts/" + slug));
    assert.equal((await fetch(origin + "/posts/" + slug)).status, 404);
  }
});

test("최신순으로 정렬하고 발행 시각이 같으면 slug 순으로 표시한다", async () => {
  await db.post.createMany({ data: ["old", "beta", "alpha"].map((slug, i) => ({
    ...post, slug, publishedAt: new Date(i ? "2020-01-01T15:00:00Z" : 0),
  })) });
  const html = await (await fetch(origin)).text();
  const links = [...html.matchAll(/href="\/posts\/([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual(links, ["alpha", "beta", "old"]);
});

test("책장은 공개된 분류마다 한 권을 표시하고 선택한 분류만 최신순으로 보여준다", async () => {
  const category = "여행 & 기록";
  await db.post.createMany({ data: [
    { ...post, category, slug: "journey", publishedAt: new Date(1000) },
    { ...post, category, slug: "journey-two", publishedAt: new Date(2000) },
    { ...post, category: "초안 분류", slug: "hidden-book" },
    { ...post, category: "예약 분류", slug: "later-book", publishedAt: new Date(Date.now() + 86400000) },
  ] });
  const html = await (await fetch(origin + "/?category=" + encodeURIComponent(category))).text();
  assert.doesNotMatch(html, /초안 분류|예약 분류/);
  assert.equal((html.match(/class="book"/g) ?? []).length, 2);
  assert.match(html, /여행 &amp; 기록 · 글 2편/);
  assert.match(html, /전체 글 보기/);
  const links = [...html.matchAll(/href="\/posts\/([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(links, ["journey-two", "journey"]);
});

test("상세 페이지에 한국 날짜와 Markdown 이미지를 표시한다", async () => {
  await db.post.create({ data: { ...post, slug: "image", publishedAt: new Date("2020-01-01T15:00:00Z") } });
  const response = await fetch(origin + "/posts/image");
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /2020-01-02/);
  assert.match(html, /<img[^>]+src="\/hills.svg"/);
  assert.equal((await fetch(origin + "/hills.svg")).status, 200);
});

test("시드를 다시 실행해도 기존 글의 수정 내용을 보존한다", async () => {
  const seed = () => execFileSync(process.execPath, ["prisma/seed.mjs"], { env });
  seed();
  const where = { slug: "radio" };
  await db.post.update({ where, data: { title: "수정한 제목" } });
  const count = await db.post.count();
  seed();
  assert.equal(await db.post.count(), count);
  assert.equal((await db.post.findUniqueOrThrow({ where })).title, "수정한 제목");
});

test("관리자 인증과 초안 작성, 발행, 수정, 삭제", async () => {
  let cookie = "";
  const send = (action, data = {}, source = origin) => fetch(origin + "/admin/api", {
    method: "POST", headers: { origin: source, cookie, "content-type": "application/json" },
    body: JSON.stringify({ action, ...data }),
  });
  assert.equal((await send("draft")).status, 401);
  assert.equal((await send("addCategory", { category: "test" })).status, 401);
  assert.equal((await send("login", { password: "wrong" })).status, 401);
  const auth = await send("login", { password: env.ADMIN_PASSWORD });
  assert.match(auth.headers.get("set-cookie"), /Path=\/;/i);
  cookie = auth.headers.get("set-cookie").split(";")[0];
  assert.equal((await send("draft", {}, "https://example.com")).status, 403);
  const category = "여행 기록";
  assert.equal((await send("addCategory", { category: " " })).status, 400);
  for (const name of [category, " 여행 기록 "]) {
    assert.equal((await send("addCategory", { category: name })).status, 200);
  }
  const editor = await (await fetch(origin + "/admin?edit=new", { headers: { cookie } })).text();
  assert.equal(editor.match(/>여행 기록<\/option>/g)?.length, 1);
  assert.match(editor, />산문<\/option>/);
  const slug = "editor-test";
  assert.equal((await send("draft", { ...post, slug, category })).status, 200);
  assert.equal((await send("draft", { ...post, slug, category })).status, 409);
  const read = () => db.post.findUniqueOrThrow({ where: { slug } });
  const { id, updatedAt } = await read();
  assert.equal((await read()).category, category);
  const path = origin + "/admin?edit=" + id;
  assert.match(await (await fetch(path)).text(), /관리자 로그인/);
  assert.match(await (await fetch(path, { headers: { cookie } })).text(), /editor-test/);
  const detail = origin + "/posts/" + slug;
  assert.equal((await fetch(detail)).status, 404);
  assert.equal((await send("publish", { ...post, id, version: updatedAt })).status, 200);
  const guest = await fetch(detail);
  assert.equal(guest.status, 200);
  assert.doesNotMatch(await guest.text(), /수정하기|admin\?edit=/);
  const admin = await (await fetch(detail, { headers: { cookie } })).text();
  assert.ok(admin.includes(`href="/admin?edit=${id}">수정하기</a>`));
  const invalid = await fetch(detail, { headers: { cookie: cookie + "invalid" } });
  assert.doesNotMatch(await invalid.text(), /수정하기/);
  assert.equal((await send("keep", { ...post, id, version: (await read()).updatedAt, title: "수정된 제목" })).status, 200);
  assert.match(await (await fetch(detail)).text(), /수정된 제목/);
  assert.equal((await send("delete", { id, version: (await read()).updatedAt })).status, 200);
  assert.equal((await fetch(detail)).status, 404);
  assert.match((await send("logout")).headers.get("set-cookie"), /Max-Age=0/i);
});

test("사진은 관리자만 첨부하고 공개 글에서 사용하는 동안만 방문자에게 제공한다", async () => {
  const headers = { origin, "content-type": "application/json" };
  const auth = await fetch(origin + "/admin/api", {
    method: "POST", headers, body: JSON.stringify({ action: "login", password: env.ADMIN_PASSWORD }),
  });
  const cookie = auth.headers.get("set-cookie").split(";")[0];
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAADElEQVQImWP4//8/AAX+Av5Y8msOAAAAAElFTkSuQmCC", "base64");
  const upload = (body, session = cookie, source = origin) => fetch(origin + "/admin/images", {
    method: "POST", headers: { origin: source, cookie: session, "content-type": "image/png" }, body,
  });
  assert.equal((await upload(png, "")).status, 401);
  assert.equal((await upload(png, cookie, "https://example.org")).status, 403);
  assert.equal((await upload("invalid")).status, 415);
  const result = await upload(png);
  assert.equal(result.status, 200);
  const { url } = await result.json();
  const photo = origin + url;
  const draft = await db.post.create({ data: { ...post, slug: "image-test", content: `![사진](${url})` } });
  const where = { id: draft.id };
  assert.equal((await fetch(photo)).status, 404);
  assert.equal((await fetch(photo, { headers: { cookie } })).status, 200);
  await db.post.update({ where, data: { publishedAt: new Date() } });
  const image = await fetch(photo);
  assert.equal(image.headers.get("content-type"), "image/webp");
  assert.equal(Buffer.from(await image.arrayBuffer()).toString("ascii", 8, 12), "WEBP");
  assert.ok((await (await fetch(origin + "/posts/image-test")).text()).includes(url));
  await db.post.delete({ where });
  assert.equal((await fetch(photo)).status, 404);
});

test("편집기의 한글 표와 이미지를 표시하고 위험한 HTML을 제거한다", async () => {
  const content = '<div data-branch><p>사진과 표</p><img src="/hills.svg" onerror="alert(42)" alt="풍경"><table><tbody><tr><th colspan="2">내용</th></tr><tr><td>서울</td><td>부산</td></tr></tbody></table><script>alert(42)</script></div>';
  await db.post.create({ data: { ...post, slug: "rich-test", content, publishedAt: new Date() } });
  const html = (await (await fetch(origin + "/posts/rich-test")).text()).split("<article>")[1].split("</article>")[0];
  assert.match(html, /<table>/);
  assert.match(html, /<td>서울<\/td>/);
  assert.match(html, /colSpan="2"/i);
  assert.match(html, /alt="풍경"/);
  assert.doesNotMatch(html, /alert\(42\)|onerror|<script/i);
});

test("공개 글의 사이트맵, 대표 URL, 본문 요약과 이미지 크기", async () => {
  const site = "https://branch.oooc.co.kr";
  const robots = await (await fetch(origin + "/robots.txt")).text();
  assert.ok(robots.includes("Sitemap: " + site + "/sitemap.xml"));
  const home = await (await fetch(origin)).text();
  assert.equal(new URL(home.match(/rel="canonical" href="([^"]+)"/)[1]).href, site + "/");
  const title = "첫 글 </script><script>예시";
  const content = '<div data-branch><p>오늘의 <strong>풍경</strong></p><img src="/hills.svg" width="320" height="180"></div>';
  const row = await db.post.create({ data: { ...post, title, content, summary: "", slug: "seo-test" } });
  const where = { id: row.id };
  const sitemap = async () => (await fetch(origin + "/sitemap.xml")).text();
  assert.doesNotMatch(await sitemap(), /seo-test|scheduled|draft|\/admin/);
  await db.post.update({ where, data: { publishedAt: new Date() } });
  const url = site + "/posts/seo-test";
  assert.ok((await sitemap()).includes("<loc>" + url + "</loc>"));
  const page = await (await fetch(origin + "/posts/seo-test")).text();
  assert.ok(page.includes('rel="canonical" href="' + url + '"'));
  assert.ok(page.includes('name="description" content="오늘의 풍경"'));
  const data = JSON.parse(page.match(/<script type="application\/ld\+json">(.+?)<\/script>/)[1]);
  assert.equal(data.headline, title);
  assert.equal(data.image, site + "/hills.svg");
  assert.match(page, /<img[^>]*width="320"[^>]*height="180"/);
  await db.post.update({ where, data: { publishedAt: null } });
  assert.ok(!(await sitemap()).includes(url));
});

test("회원은 자신의 글만 수정하고 로그아웃된 세션은 다시 쓸 수 없다", async () => {
  const request = (path, body, cookie = "") => fetch(origin + path, {
    method: "POST", headers: { origin, cookie, "content-type": "application/json" }, body: JSON.stringify(body),
  });
  const credentials = { email: "Author@example.com", password: randomUUID() };
  const signup = async email => {
    const res = await request("/account/api", { ...credentials, email, action: "signup", admin: true });
    assert.equal(res.status, 200);
    return res.headers.get("set-cookie").split(";")[0];
  };
  const first = await signup(credentials.email);
  const second = await signup("other@example.com");
  const send = (cookie, action, data = {}) => request("/admin/api", { action, ...data }, cookie);
  const read = (path, cookie) => fetch(origin + path, { headers: { cookie } });
  assert.equal((await request("/account/api", { ...credentials, action: "signup" })).status, 409);
  assert.equal((await send(first, "addCategory", { category: "신규" })).status, 403);
  assert.equal((await send(first, "draft", { ...post, category: "새 분류" })).status, 400);
  const slug = "member-writing";
  assert.equal((await send(first, "publish", { ...post, slug, authorId: null })).status, 200);
  const row = await db.post.findUniqueOrThrow({ where: { slug } });
  const member = await db.member.findUniqueOrThrow({ where: { email: credentials.email.toLowerCase() } });
  assert.equal(row.authorId, member.id);
  assert.notEqual(member.passwordHash, credentials.password);
  const edit = "/admin?edit=" + row.id;
  assert.equal((await read(edit, second)).status, 404);
  assert.equal((await read(edit, first)).status, 200);
  assert.doesNotMatch(await (await read("/admin", second)).text(), /member-writing|테스트 글/);
  assert.doesNotMatch(await (await read("/posts/" + slug, second)).text(), /수정하기/);
  assert.match(await (await read("/posts/" + slug, first)).text(), /수정하기/);
  const data = { ...post, id: row.id, version: row.updatedAt, title: "본인만 수정" };
  assert.equal((await send(second, "keep", data)).status, 404);
  assert.equal((await send(first, "delete", data)).status, 403);
  assert.equal((await send(first, "keep", data)).status, 200);
  const other = await db.member.findUniqueOrThrow({ where: { email: "other@example.com" } });
  assert.equal(other.isAdmin, false);
  await db.member.update({ where: { id: other.id }, data: { isAdmin: true } });
  assert.equal((await read(edit, second)).status, 200);
  assert.match(await (await read("/posts/" + slug, second)).text(), /수정하기/);
  assert.equal((await send(second, "addCategory", { category: "관리자 분류" })).status, 200);
  await db.member.update({ where: { id: other.id }, data: { isAdmin: false } });
  assert.equal((await read(edit, second)).status, 404);
  assert.equal((await send(first, "logout")).status, 200);
  assert.equal((await send(first, "draft", post)).status, 401);
  assert.equal((await request("/account/api", { ...credentials, action: "login", password: randomUUID() })).status, 401);
  assert.equal((await request("/account/api", { ...credentials, action: "login" })).status, 200);
});

test("자동 저장은 공개본을 바꾸지 않고 수정 저장이 성공하면 정리된다", async () => {
  let cookie = "";
  const send = (action, data) => fetch(origin + "/admin/api", {
    method: "POST", headers: { origin, cookie, "content-type": "application/json" },
    body: JSON.stringify({ action, ...data }),
  });
  assert.equal((await send("autosave", {})).status, 401);
  const login = await send("login", { password: env.ADMIN_PASSWORD });
  cookie = login.headers.get("set-cookie").split(";")[0];
  const data = { ...post, owner: "admin", slug: "auto-check", autosaveId: randomUUID(), revision: 0 };
  assert.equal((await send("autosave", data)).status, 200);
  assert.equal((await fetch(origin + "/posts/auto-check")).status, 404);
  assert.equal((await send("autosave", data)).status, 409);
  assert.equal((await send("autosave", { ...data, revision: 1, owner: "other" })).status, 409);
  assert.equal((await send("autosave", { ...data, revision: 1 })).status, 200);
  assert.equal((await send("publish", { ...data, revision: 2 })).status, 200);
  const row = await db.post.findUniqueOrThrow({ where: { slug: data.slug } });
  const edit = { ...data, id: row.id, version: row.updatedAt, autosaveId: randomUUID(), title: "비공개 수정본" };
  assert.equal((await send("autosave", edit)).status, 200);
  assert.doesNotMatch(await (await fetch(origin + "/posts/auto-check")).text(), /비공개 수정본/);
  assert.equal((await send("keep", { ...edit, revision: 1 })).status, 200);
  assert.match(await (await fetch(origin + "/posts/auto-check")).text(), /비공개 수정본/);
  assert.equal(await db.autosave.count({ where: { id: { in: [data.autosaveId, edit.autosaveId] } } }), 0);
});

test("카테고리 관리자가 표지를 등록, 분류 변경, 제거하고 공개된 책에만 표지가 노출된다", async () => {
  let cookie = "";
  const save = (fields, file) => {
    const body = new FormData();
    for (const [key, value] of Object.entries(fields)) body.set(key, value);
    if (file) body.set("cover", new Blob([file], { type: "image/png" }), "cover.png");
    return fetch(origin + "/admin/categories/api", { method: "POST", headers: { origin, cookie }, body });
  };
  const name = "여행 앨범";
  assert.equal((await save({ name })).status, 403);
  const auth = await fetch(origin + "/admin/api", { method: "POST", headers: { origin, "content-type": "application/json" },
    body: JSON.stringify({ action: "login", password: env.ADMIN_PASSWORD }) });
  cookie = auth.headers.get("set-cookie").split(";")[0];
  assert.equal((await save({ name }, "invalid")).status, 400);
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAADElEQVQImWP4//8/AAX+Av5Y8msOAAAAAElFTkSuQmCC", "base64");
  const result = await save({ name }, png);
  assert.equal(result.status, 200);
  const { coverId } = await result.json();
  const url = origin + "/covers/" + coverId;
  assert.equal((await fetch(url)).status, 404);
  assert.equal((await fetch(url, { headers: {cookie} })).status, 200);
  assert.equal((await save({ name })).status, 409);
  const row = await db.post.create({data:{...post, category:name, slug:"cover-test", publishedAt:new Date()}});
  const renamed = "도시 여행";
  assert.equal((await save({ original:name, previousCover:coverId, name:renamed })).status, 200);
  assert.equal((await db.post.findUniqueOrThrow({where:{id:row.id}})).category, renamed);
  assert.equal((await fetch(url)).headers.get("content-type"), "image/webp");
  const withCover = await (await fetch(origin)).text();
  assert.ok(withCover.includes("/covers/" + coverId));
  assert.match(withCover, /class="book-cover" role="img" aria-label="도시 여행"/);
  assert.equal((await save({ original:renamed, previousCover:coverId, name:renamed, remove:"true" })).status, 200);
  assert.equal((await fetch(url)).status, 404);
  const fallback = await (await fetch(origin)).text();
  assert.match(fallback, /class="book-cover" role="img" aria-label="도시 여행"/);
  assert.ok(fallback.includes('class="book-title">도시 여행'));
});
