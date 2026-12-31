import { Prisma } from "@prisma/client";
import { db } from "@/lib/posts";
import { viewer, login, logout } from "../session";

function error(message: string, status = 400) {
  return Response.json({ message }, { status });
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin || !["https", "http"].some(protocol => origin === protocol + "://" + request.headers.get("host"))
    || request.headers.get("content-type") !== "application/json") {
    return error("요청 출처를 확인하세요.", 403);
  }
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return error("잘못된 요청입니다.");
  const field = (key: string) => typeof body[key] === "string" ? body[key] as string : "";
  const action = field("action");
  if (action === "login") {
    return await login(field("password"), origin.startsWith("https:"))
      ? Response.json({}) : error("비밀번호를 확인하세요.", 401);
  }
  const user = await viewer();
  if (!user) return error("새 탭에서 다시 로그인한 뒤 저장하세요.", 401);
  if (action === "logout") {
    await logout();
    return Response.json({});
  }

  if (!user.admin && ["addCategory", "delete"].includes(action)) return error("관리자만 가능합니다.", 403);
  if (action === "addCategory") {
    const name = field("category").trim();
    if (!name || name.length > 50 || /[\r\n]/.test(name)) {
      return error("카테고리 이름을 1~50자로 입력하세요.");
    }
    await db.$executeRaw`INSERT INTO "Category" ("name") VALUES (${name}) ON CONFLICT DO NOTHING`;
    return Response.json({ name });
  }

  const id = field("id");
  const scope = { id, authorId: user.admin ? undefined : user.id };
  const previous = id ? await db.post.findUnique({ where: scope }) : null;
  if (id && !previous) return error("글을 찾을 수 없습니다.", 404);
  if (id && (!previous || previous.updatedAt.toISOString() !== field("version"))) {
    return error("글이 변경되거나 삭제됐어요. 내용을 복사한 뒤 새로고침하세요.", 409);
  }
  const where = { ...scope, updatedAt: previous?.updatedAt };
  if (action === "delete" && previous) {
    await db.post.delete({ where });
    return Response.json({});
  }
  if (!["draft", "publish", "keep"].includes(action) || (action === "keep" && !previous)) {
    return error("잘못된 저장 방식입니다.");
  }
  const title = field("title").trim();
  const content = field("content");
  const slug = previous?.slug ?? (field("slug").trim() || crypto.randomUUID());
  if (!previous && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) return error("주소에는 영문 소문자와 숫자, 단어 사이의 하이픈만 사용할 수 있어요.");
  const publishedAt = action === "draft" ? null : action === "keep" ? previous?.publishedAt :
    previous?.publishedAt && previous.publishedAt <= new Date() ? previous.publishedAt : new Date();
  if (publishedAt && (!title || !content.trim())) return error("제목과 본문을 입력하세요.");
  const category = field("category").trim() || "일상";
  if (!user.admin && category !== previous?.category && !await db.category.findUnique({ where: { name: category } })
    && !await db.post.findFirst({ where: { category, publishedAt: { lte: new Date() } }, select: { id: true } })) {
    return error("목록에 있는 카테고리를 선택하세요.");
  }
  const data = {
    slug, title: title || "제목 없는 글", content, publishedAt,
    category, summary: field("summary").trim(),
  };
  try {
    if (previous) await db.post.update({ where, data });
    else await db.post.create({ data: { ...data, authorId: user.id } });
    return Response.json({});
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return error("이미 사용 중인 글 주소입니다.", 409);
    }
    throw e;
  }
}
