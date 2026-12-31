import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { OAuth2Client } from "google-auth-library";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/posts";
import { signInMember, viewer } from "../../admin/session";

const google = new OAuth2Client();
const attempts = new Map<string, { count: number; until: number }>();

function limited(email: string) {
  const now = Date.now();
  const current = attempts.get(email);
  if (current && current.until > now) return ++current.count > 10;
  if (attempts.size >= 5000) {
    for (const [key, entry] of attempts) if (entry.until <= now) attempts.delete(key);
    if (attempts.size >= 5000) return true;
  }
  attempts.set(email, { count: 1, until: now + 300_000 });
  return false;
}

function derive(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 },
      (err, key) => err ? reject(err) : resolve(key));
  });
}

function error(message: string, status = 400) {
  return Response.json({ message }, { status });
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin || !["http", "https"].some(p => origin === p + "://" + request.headers.get("host"))
    || request.headers.get("content-type") !== "application/json") return error("잘못된 요청입니다.", 403);
  const body = await request.json().catch(() => null);
  if (!body || await viewer()) return error("로그인 상태를 확인하세요.");
  if (body.action === "signup" && process.env.EMAIL_SIGNUP_ENABLED !== "true") {
    return error("현재 이메일 회원가입을 받지 않습니다.", 403);
  }
  const secure = origin.startsWith("https:");
  try {
    if (body.action === "google") {
      const audience = process.env.GOOGLE_CLIENT_ID;
      if (!audience) return error("Google 로그인이 설정되지 않았습니다.", 503);
      if (typeof body.credential !== "string" || body.credential.length > 8192) return error("잘못된 요청입니다.");
      const ticket = await google.verifyIdToken({ idToken: body.credential, audience }).catch(() => null);
      const profile = ticket?.getPayload();
      if (!profile?.email_verified || !profile.email || !profile.sub) return error("Google 계정을 확인할 수 없습니다.", 401);
      const member = await db.member.findUnique({
        where: { googleSub: profile.sub },
        select: { id: true },
      });
      if (!member) return error("기존에 연결된 Google 계정만 로그인할 수 있습니다.", 403);
      await signInMember(member.id, secure);
      return Response.json({});
    }

    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = body.password;
    if (!["login", "signup"].includes(body.action) || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      return error("이메일 주소를 확인하세요.");
    if (typeof password !== "string" || password.length < 10 || password.length > 128)
      return error("비밀번호는 10~128자로 입력하세요.");
    if (limited(email)) return error("잠시 후 다시 시도하세요.", 429);

    if (body.action === "signup") {
      const salt = randomBytes(16).toString("hex");
      const hash = await derive(password, salt);
      const member = await db.member.create({
        data: { email, passwordHash: salt + ":" + hash.toString("hex") }, select: { id: true },
      });
      await signInMember(member.id, secure);
    } else {
      const member = await db.member.findUnique({ where: { email } });
      const [salt, hash] = member?.passwordHash?.split(":") ?? ["missing", ""];
      const actual = await derive(password, salt);
      if (!member || !hash || !timingSafeEqual(actual, Buffer.from(hash, "hex")))
        return error("이메일 또는 비밀번호를 확인하세요.", 401);
      await signInMember(member.id, secure);
    }
    attempts.delete(email);
    return Response.json({});
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")
      return error("이미 사용 중인 이메일입니다. 처음 가입한 방법으로 로그인하세요.", 409);
    throw e;
  }
}
