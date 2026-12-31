import { db } from "@/lib/posts";
import { viewer, canEdit } from "../../session";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[a-f0-9-]{36}$/.test(id)) return new Response(null, { status: 404 });
  const image = await db.image.findUnique({ where: { id }, select: { ownerId: true } });
  if (!image) return new Response(null, { status: 404 });
  if (!canEdit(await viewer(), image.ownerId)) {
    const published = await db.post.findFirst({
      where: {
        publishedAt: { lte: new Date() }, content: { contains: "/admin/images/" + id },
        OR: [{ authorId: image.ownerId }, { authorId: null }],
      },
      select: { id: true },
    });
    if (!published) return new Response(null, { status: 404 });
  }
  const photo = await db.image.findUnique({ where: { id }, select: { data: true } });
  if (!photo) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(photo.data), { headers: {
    "Content-Type": "image/webp", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
  } });
}
