import { db } from "@/lib/posts";
import { viewer } from "../../admin/session";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const category = await db.category.findUnique({ where: { coverId: id }, select: { name: true } });
  if (!category) return new Response(null, { status: 404 });
  const published = await db.post.findFirst({
    where: { category: category.name, publishedAt: { lte: new Date() } }, select: { id: true },
  });
  if (!published && !(await viewer())?.admin) return new Response(null, { status: 404 });
  const record = await db.category.findUnique({ where: { coverId: id }, select: { cover: true } });
  if (!record?.cover) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(record.cover), { headers: {
    "Content-Type": "image/webp", "Cache-Control": "private, no-cache", "X-Content-Type-Options": "nosniff",
  } });
}
