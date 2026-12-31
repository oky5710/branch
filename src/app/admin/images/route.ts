import sharp from "sharp";
import { db } from "@/lib/posts";
import { viewer } from "../session";

export async function POST(request: Request) {
  const user = await viewer();
  if (!user) return new Response(null, { status: 401 });
  const origin = request.headers.get("origin");
  if (!["http", "https"].some(p => origin === p + "://" + request.headers.get("host"))) {
    return new Response(null, { status: 403 });
  }
  const size = Number(request.headers.get("content-length"));
  if (!size || size > 10 * 1024 * 1024) return new Response(null, { status: 413 });

  let data;
  try {
    const image = sharp(await request.arrayBuffer(), { limitInputPixels: 60_000_000 });
    const { format, pages } = await image.metadata();
    if (!["jpeg", "png", "webp"].includes(format) || (pages ?? 1) > 1) {
      return new Response(null, { status: 415 });
    }
    data = await image.rotate().resize(2400, 2400, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 86 }).toBuffer();
  } catch {
    return new Response(null, { status: 415 });
  }
  const { id } = await db.image.create({ data: { data: new Uint8Array(data), ownerId: user.id }, select: { id: true } });
  return Response.json({ url: "/admin/images/" + id });
}
