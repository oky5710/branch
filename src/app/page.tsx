import Link from "next/link";
import { getPosts } from "@/lib/posts";

export const dynamic = "force-dynamic";

export default async function Home() {
  const posts = await getPosts();
  return (
    <>
      <section className="hero">
        <small>PERSONAL JOURNAL</small>
        <h1>느리게 써 내려간<br />하루의 조각들</h1>
      </section>
      <section id="posts">
        <h2>글 모음 <sup>{posts.length}</sup></h2>
        {posts.map(({ slug, title, date, category, summary }) => (
          <Link className="row" href={"/posts/" + slug} key={slug}>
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
