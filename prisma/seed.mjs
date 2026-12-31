import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import matter from "gray-matter";

const directory = path.join(process.cwd(), "content/posts");

function getPosts() {
  return readdirSync(directory)
    .filter((file) => file.endsWith(".md"))
    .map((file) => {
      const slug = file.slice(0, -3);
      const { data, content } = matter(readFileSync(path.join(directory, file), "utf8"));
      const { title, date, category, summary } = data;
      if (
        !/^[a-z0-9-]+$/.test(slug) ||
        ![title, date, category, summary].every((v) => typeof v === "string" && v.trim()) ||
        !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
        !Number.isFinite(Date.parse(date)) ||
        new Date(date).toISOString().slice(0, 10) !== date ||
        !content.trim()
      ) {
        throw new Error(file + "의 파일명, 메타데이터 또는 본문을 확인하세요.");
      }
      return { slug, title: String(title), date: String(date), category: String(category), summary: String(summary), content };
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}

import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();
try {
  const result = await db.post.createMany({
    data: getPosts().map(({ date, ...post }) => ({
      ...post,
      publishedAt: new Date(date + "T00:00:00+09:00"),
    })),
    skipDuplicates: true,
  });
  console.log("추가한 글", result.count);
} finally {
  await db.$disconnect();
}
