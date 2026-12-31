import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/posts";
import { viewer, configured } from "./session";
import { Editor, Session } from "./forms";
import "./admin.css";

export const dynamic = "force-dynamic";

export const metadata = { title: "글 관리", robots: { index: false } };

export default async function Admin({ searchParams }: { searchParams: Promise<{ edit?: string }> }) {
  const user = await viewer();
  if (!user && !configured) return <p>.env에 ADMIN_PASSWORD를 24자 이상으로 설정한 뒤 서버를 다시 시작하세요.</p>;
  if (!user) return <Session action="login" />;
  const { edit } = await searchParams;
  if (typeof edit === "string") {
    const post = edit === "new" ? null : await db.post.findUnique({ where: { id: edit, authorId: user.admin ? undefined : user.id } }) ?? notFound();
    const categories = await db.$queryRaw<{ name: string }[]>`
      SELECT "name" FROM "Category"
      UNION
      SELECT trim("category") FROM "Post" WHERE trim("category") <> ''
        AND (${user.admin} OR "publishedAt" <= NOW() OR "authorId" = ${user.id})
    `;
    const names = categories.map(c => c.name).sort((a, b) => a.localeCompare(b, "ko"));
    return <Editor admin={user.admin} key={edit} post={post} categories={names} />;
  }
  const posts = await db.post.findMany({
    where: { authorId: user.admin ? undefined : user.id },
    orderBy: { updatedAt: "desc" },
    select: { id: true, title: true, category: true, publishedAt: true, updatedAt: true },
  });
  return <section className="admin">
    <div className="tools"><h2>{user.admin ? "글 관리" : "내 글"} <sup>{posts.length}</sup></h2>
      <Session action="logout" /><Link className="primary" href="/admin?edit=new">＋ 새 글</Link>
    </div>
    {posts.map(p => <Link key={p.id} href={`/admin?edit=${p.id}`} className="row">
      <span>{!p.publishedAt ? "초안" : p.publishedAt > new Date() ? "예약" : "공개"}</span>
      <div><small>{p.category}</small><h3>{p.title}</h3></div>
      <time>{p.updatedAt.toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul" })} 수정</time>
      <b>↗</b>
    </Link>)}
    {!posts.length && <p>새 글을 눌러 첫 이야기를 시작하세요.</p>}
  </section>;
}
