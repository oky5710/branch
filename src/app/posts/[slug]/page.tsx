import type { Metadata } from "next";
import { jsonLd, postPreview, postUrl, siteName } from "@/lib/seo";
import Link from "next/link";
import { notFound } from "next/navigation";
import { viewer, canEdit } from "../../admin/session";
import { BodyContent } from "../../body-content";
import { getPost } from "@/lib/posts";

type Props = { params: Promise<{ slug: string }> };

export const dynamic = "force-dynamic";

async function findPost({ params }: Props) {
  const { slug } = await params;
  const post = await getPost(slug);
  if (!post?.publishedAt) notFound();
  const publishedTime = post.publishedAt.toISOString();
  const modifiedTime = new Date(Math.max(+post.updatedAt, +post.publishedAt)).toISOString();
  return {
    ...post, ...postPreview(post.content, post.summary, post.title),
    url: postUrl(post.slug), publishedTime, modifiedTime,
  };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { title, description, url, publishedTime, modifiedTime, category, image } = await findPost(props);
  const images = image ? [image] : undefined;
  return {
    title, description, alternates: { canonical: url },
    openGraph: {
      type: "article", title, description, url, siteName, locale: "ko_KR",
      publishedTime, modifiedTime, section: category, images,
    },
    twitter: { card: image ? "summary_large_image" : "summary", title, description, images },
  };
}

export default async function Post(props: Props) {
  const [post, user] = await Promise.all([findPost(props), viewer()]);
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd({
        "@context": "https://schema.org", "@type": "BlogPosting",
        headline: post.title, description: post.description, articleSection: post.category,
        mainEntityOfPage: post.url, url: post.url, inLanguage: "ko-KR", image: post.image,
        datePublished: post.publishedTime, dateModified: post.modifiedTime,
      }) }} />
      <article>
        <div className="post-meta">
          <small>{post.category} · <time dateTime={post.date}>{post.date}</time></small>
          {canEdit(user, post.authorId) && <Link className="post-edit" href={`/admin?edit=${encodeURIComponent(post.id)}`}>수정하기</Link>}
        </div>
        <h1>{post.title}</h1>
        <BodyContent content={post.content} />
        <Link href="/#posts">← 글 모음으로</Link>
      </article>
    </>
  );
}
