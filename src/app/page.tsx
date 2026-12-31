import type { Metadata } from "next";
import { jsonLd, siteDescription, siteName, siteUrl } from "@/lib/seo";
import Link from "next/link";
import { getPosts } from "@/lib/posts";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
  openGraph: {
    type: "website", siteName, locale: "ko_KR", url: "/",
    title: "branch — 일상의 산문과 짧은 이야기", description: siteDescription,
  },
};

export default async function Home() {
  const posts = await getPosts();
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd({
        "@context": "https://schema.org", "@type": "WebSite",
        name: siteName, url: siteUrl + "/", inLanguage: "ko-KR", description: siteDescription,
      }) }} />
      <section className="hero">
        <h1>인간으로 살아간다는 것의 기괴함과 경이로움</h1>
      </section>
      <section id="posts">
        <h2>글 모음 <sup>{posts.length}</sup></h2>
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
