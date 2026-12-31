import type { MetadataRoute } from "next";
import { db } from "@/lib/posts";
import { postUrl, siteUrl } from "@/lib/seo";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const posts = await db.post.findMany({
    where: { publishedAt: { lte: new Date() } },
    select: { slug: true, updatedAt: true, publishedAt: true },
    orderBy: { slug: "asc" },
  });
  return [
    { url: siteUrl + "/" },
    ...posts.map(({ slug, updatedAt, publishedAt }) => ({
      url: postUrl(slug),
      lastModified: publishedAt && publishedAt > updatedAt ? publishedAt : updatedAt,
    })),
  ];
}
