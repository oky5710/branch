import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { cache } from "react";
import { db } from "@/lib/posts";

const name = "branch-session";
const lifetime = 8 * 3600;
const password = process.env.ADMIN_PASSWORD ?? "";
export const configured = password.length >= 24;

const digest = (value: string) => createHash("sha256").update(value).digest();
function equal(a: string, b: string) {
  return timingSafeEqual(digest(a), digest(b));
}

function token(expires: string) {
  return expires + "." + createHmac("sha256", password).update("branch:" + expires).digest("hex");
}

type Viewer = { admin: true; id: null } | { admin: boolean; id: string };
export const viewer = cache(async (): Promise<Viewer | null> => {
  const value = (await cookies()).get(name)?.value ?? "";
  if (value.startsWith("member.")) {
    const session = await db.memberSession.findFirst({
      where: { digest: digest(value).toString("hex"), expiresAt: { gt: new Date() } },
      select: { memberId: true, member: { select: { isAdmin: true } } },
    });
    return session ? { admin: session.member.isAdmin, id: session.memberId } : null;
  }
  const expires = value.split(".")[0];
  return configured && Number(expires) > Date.now() && equal(value, token(expires))
    ? { admin: true, id: null } : null;
});

export function canEdit(user: Viewer | null, authorId: string | null) {
  return !!user && (user.admin || user.id === authorId);
}

async function replaceCookie(value: string, secure: boolean) {
  const jar = await cookies();
  const old = jar.get(name)?.value;
  if (old?.startsWith("member.")) {
    await db.memberSession.deleteMany({ where: { digest: digest(old).toString("hex") } });
  }
  jar.set(name, value, { httpOnly: true, sameSite: "lax", secure, path: "/", maxAge: value ? lifetime : 0 });
}

export async function login(input: string, secure: boolean) {
  if (!configured || !equal(input, password)) return false;
  await replaceCookie(token(String(Date.now() + lifetime * 1000)), secure);
  return true;
}

export async function signInMember(memberId: string, secure: boolean) {
  const value = "member." + randomBytes(32).toString("hex");
  await db.memberSession.deleteMany({ where: { expiresAt: { lte: new Date() } } });
  await db.memberSession.create({ data: {
    digest: digest(value).toString("hex"), memberId, expiresAt: new Date(Date.now() + lifetime * 1000),
  } });
  await replaceCookie(value, secure);
}

export async function logout() {
  await replaceCookie("", false);
}
