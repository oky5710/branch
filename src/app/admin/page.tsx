import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/posts";
import { viewer, configured } from "./session";
import { Editor, Session } from "./forms";
import "./admin.css";

export const dynamic = "force-dynamic";

export const metadata = { title: "글 관리", robots: { index: false } };

export default async function Admin({ searchParams }: { searchParams: Promise<{ edit?: string; draft?: string }> }) {
  const user = await viewer();
  if (!user && !configured) return <p>.env에 ADMIN_PASSWORD를 24자 이상으로 설정한 뒤 서버를 다시 시작하세요.</p>;
  if (!user) return <Session action="login" />;
  const owner = user.id ?? "admin";
  const { edit, draft } = await searchParams;
  if (typeof edit === "string") {
    const post = edit === "new" ? null : await db.post.findUnique({ where: { id: edit, authorId: user.admin ? undefined : user.id } }) ?? notFound();
    const autosave = post
      ? await db.autosave.findUnique({ where: { owner_postId: { owner, postId: post.id } } })
      : typeof draft === "string"
        ? await db.autosave.findUnique({ where: { id: draft, owner, postId: null } }) ?? notFound()
        : null;
    const categories = await db.$queryRaw<{ name: string }[]>`
      SELECT "name" FROM "Category"
      UNION
      SELECT trim("category") FROM "Post" WHERE trim("category") <> ''
        AND (${user.admin} OR "publishedAt" <= NOW() OR "authorId" = ${user.id})
    `;
    const names = categories.map(c => c.name).sort((a, b) => a.localeCompare(b, "ko"));
    if (autosave?.category && !names.includes(autosave.category)) names.push(autosave.category);
    return <Editor owner={owner} autosave={autosave} admin={user.admin} key={autosave?.id ?? edit} post={post} categories={names} />;
  }
  const drafts = await db.autosave.findMany({
    where: { owner, postId: null }, orderBy: { savedAt: "desc" },
    select: { id: true, title: true, category: true },
  });
  const posts = await db.post.findMany({
    where: { authorId: user.admin ? undefined : user.id },
    orderBy: { updatedAt: "desc" },
    select: { autosaves: { where: { owner }, select: { id: true } }, id: true, title: true, category: true, publishedAt: true, updatedAt: true },
  });
  return <section className="admin">
    <div className="tools"><h2>{user.admin ? "글 관리" : "내 글"} <sup>{posts.length + drafts.length}</sup></h2>
      {user.admin && <Link href="/admin/categories">카테고리 관리</Link>}
      <Session action="logout" /><Link className="primary" href="/admin?edit=new">＋ 새 글</Link>
    </div>
    {drafts.map(d => <Link key={d.id} href={`/admin?edit=new&draft=${encodeURIComponent(d.id)}`} className="row">
      <span>자동 저장</span>
      <div><small>{d.category}</small><h3>{d.title || "제목 없는 글"}</h3></div>
      <small>이어서 쓰기</small><b>↗</b>
    </Link>)}
    {posts.map(p => <Link key={p.id} href={`/admin?edit=${p.id}`} className="row">
      <span>{!p.publishedAt ? "초안" : p.publishedAt > new Date() ? "예약" : "공개"}</span>
      <div><small>{p.category}{p.autosaves.length > 0 && " · 자동 저장본 있음"}</small><h3>{p.title}</h3></div>
      <time>{p.updatedAt.toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul" })} 수정</time>
      <b>↗</b>
    </Link>)}
    {!posts.length && !drafts.length && <p>새 글을 눌러 첫 이야기를 시작하세요.</p>}
  </section>;
}
