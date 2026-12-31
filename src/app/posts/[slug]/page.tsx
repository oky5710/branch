import Link from "next/link";
import { notFound } from "next/navigation";
import Markdown from "react-markdown";
import { getPost } from "@/lib/posts";

type Props = { params: Promise<{ slug: string }> };

export const dynamic = "force-dynamic";

async function findPost({ params }: Props) {
  const { slug } = await params;
  return (await getPost(slug)) ?? notFound();
}

export async function generateMetadata(props: Props) {
  const post = await findPost(props);
  return { title: post.title, description: post.summary };
}

export default async function Post(props: Props) {
  const post = await findPost(props);
  return (
    <article>
      <small>{post.category} · <time dateTime={post.date}>{post.date}</time></small>
      <h1>{post.title}</h1>
      <div className="prose"><Markdown>{post.content}</Markdown></div>
      <Link href="/#posts">← 글 모음으로</Link>
    </article>
  );
}
