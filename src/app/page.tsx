import type { Metadata } from "next";
import { jsonLd, siteDescription, siteName, siteUrl } from "@/lib/seo";
import Link from "next/link";
import { Bookshelf } from "./bookshelf";
import { db, getPosts } from "@/lib/posts";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
  openGraph: {
    type: "website", siteName, locale: "ko_KR", url: "/",
    title: "branch — 일상의 산문과 짧은 이야기", description: siteDescription,
  },
};

export default async function Home({ searchParams }: { searchParams: Promise<{ category?: string }> }) {
  const [all, { category }] = await Promise.all([getPosts(), searchParams]);
  const counts = new Map<string, number>();
  for (const post of all) counts.set(post.category, (counts.get(post.category) ?? 0) + 1);
  const covers = await db.category.findMany({
    where: { name: { in: [...counts.keys()] } }, select: { name: true, coverId: true },
  });
  const coverIds = new Map(covers.map(c => [c.name, c.coverId]));
  const books = [...counts].sort(([a], [b]) => a.localeCompare(b, "ko"))
    .map(([name, count]) => ({ name, count, coverId: coverIds.get(name) }));
  const selected = category && counts.has(category) ? category : undefined;
  const posts = selected ? all.filter(post => post.category === selected) : all;
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd({
        "@context": "https://schema.org", "@type": "WebSite",
        name: siteName, url: siteUrl + "/", inLanguage: "ko-KR", description: siteDescription,
      }) }} />
      <section className="hero">
        <h1>인간으로 살아간다는 것의 기괴함과 경이로움</h1>
      </section>
      {books.length > 0 && <Bookshelf books={books} selected={selected} />}
      <section id="posts">
        <h2>
          {selected && <Link href="/" scroll={false} className="all-posts">전체 글 보기</Link>}
          {selected ?? "글 모음"} <sup>{posts.length}</sup>
        </h2>
        {posts.map(({ slug, title, date, category, summary }) => (
          <Link className="row" href={"/posts/" + encodeURIComponent(slug)} key={slug}>
            <span>{category}</span>
            <div><h3>{title}</h3><p>{summary}</p></div>
            <time dateTime={date}>{date.replaceAll("-", ". ")}</time>
            <b aria-hidden>↗</b>
          </Link>
        ))}
        {!posts.length && <p>아직 발행한 글이 없습니다.</p>}
      </section>
    </>
  );
}
