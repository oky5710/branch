import { PrismaClient } from "@prisma/client";
import { cache } from "react";

const globalDb = globalThis as typeof globalThis & { db?: PrismaClient };
export const db = globalDb.db ?? new PrismaClient();
if (process.env.NODE_ENV !== "production") globalDb.db = db;

const formatter = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" });

export async function getPosts() {
  const posts = await db.post.findMany({
    where: { publishedAt: { lte: new Date() } },
    orderBy: [{ publishedAt: "desc" }, { slug: "asc" }],
    select: { slug: true, title: true, category: true, summary: true, publishedAt: true },
  });
  return posts.map((post) => ({ ...post, date: formatter.format(post.publishedAt!) }));
}

export const getPost = cache(async (slug: string) => {
  const post = await db.post.findFirst({
    where: { slug, publishedAt: { lte: new Date() } },
  });
  return post && { ...post, date: formatter.format(post.publishedAt!) };
});
