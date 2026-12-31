import { db } from "@/lib/posts";
import { authorized } from "../../session";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[a-f0-9-]{36}$/.test(id)) return new Response(null, { status: 404 });
  if (!await authorized()) {
    const published = await db.post.findFirst({
      where: { publishedAt: { lte: new Date() }, content: { contains: "/admin/images/" + id } },
      select: { id: true },
    });
    if (!published) return new Response(null, { status: 404 });
  }
  const [image] = await db.$queryRaw<{ data: Uint8Array }[]>`
    SELECT "data" FROM "Image" WHERE "id" = ${id}
  `;
  if (!image) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(image.data), { headers: {
    "Content-Type": "image/webp", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
  } });
}
