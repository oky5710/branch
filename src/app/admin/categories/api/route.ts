import { Prisma } from "@prisma/client";
import sharp from "sharp";
import { db } from "@/lib/posts";
import { viewer } from "../../session";

function error(message: string, status = 400) {
  return Response.json({ message }, { status });
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (!["https", "http"].some(p => origin === p + "://" + request.headers.get("host")) ||
    !(await viewer())?.admin) return error("관리자 로그인이 필요합니다.", 403);
  const limit = 10 * 1024 * 1024;
  if (Number(request.headers.get("content-length")) > limit + 65536) return error("표지는 10MB까지 가능합니다.", 413);
  const form = await request.formData().catch(() => null);
  if (!form) return error("입력 내용을 확인하세요.");
  const name = String(form.get("name") ?? "").trim();
  const original = String(form.get("original") ?? "");
  const previousCover = String(form.get("previousCover") ?? "") || null;
  if (!name || name.length > 50 || /[\r\n]/.test(name)) return error("카테고리 이름을 1~50자로 입력하세요.");
  const file = form.get("cover");
  let cover: { coverId: string | null; cover: Uint8Array<ArrayBuffer> | null } | undefined;
  if (file instanceof File && file.size) {
    if (file.size > limit) return error("표지는 10MB까지 가능합니다.", 413);
    try {
      const image = sharp(await file.arrayBuffer(), { limitInputPixels: 60_000_000 });
      const { format, pages } = await image.metadata();
      if (!["jpeg", "png", "webp"].includes(format) || (pages ?? 1) > 1) return error("JPG, PNG, WebP 정지 이미지를 선택하세요.");
      const data = await image.rotate().resize(1600, 2300, { fit: "inside", withoutEnlargement: true }).webp({ quality: 88 }).toBuffer();
      cover = { coverId: crypto.randomUUID(), cover: new Uint8Array(data) };
    } catch {
      return error("이미지를 읽지 못했습니다. 다른 사진을 선택하세요.");
    }
  } else if (form.get("remove") === "true") {
    cover = { cover: null, coverId: null };
  }
  try {
    const saved = await db.$transaction(async tx => {
      const data = { name, ...cover };
      const select = { name: true, coverId: true };
      if (!original) {
        return tx.category.create({ data, select });
      }
      const updated = await tx.category.update({ where: { name: original, AND: { coverId: previousCover } }, data, select });
      if (original !== name) {
        // A rename is not a new revision of the contents of a post.
        await tx.$executeRaw`UPDATE "Post" SET "category" = ${name} WHERE "category" = ${original}`;
        await tx.$executeRaw`UPDATE "Autosave" SET "category" = ${name} WHERE "category" = ${original}`;
      }
      return updated;
    });
    return Response.json(saved);
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError) {
      if (e.code === "P2002") return error("이미 사용 중인 카테고리 이름입니다.", 409);
      if (e.code === "P2025") return error("다른 곳에서 수정했습니다. 페이지를 새로고침하세요.", 409);
    }
    throw e;
  }
}
