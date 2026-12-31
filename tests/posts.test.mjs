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
const env = { ...process.env, ADMIN_PASSWORD: randomUUID(), DATABASE_URL: url.href };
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
  assert.equal((await fetch(detail)).status, 200);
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
