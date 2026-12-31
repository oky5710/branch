import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

const name = "branch-admin";
const lifetime = 8 * 3600;
const password = process.env.ADMIN_PASSWORD ?? "";
export const configured = password.length >= 24;

function equal(a: string, b: string) {
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(a), digest(b));
}

function token(expires: string) {
  return expires + "." + createHmac("sha256", password).update("branch:" + expires).digest("hex");
}

export async function authorized() {
  const value = (await cookies()).get(name)?.value ?? "";
  const expires = value.split(".")[0];
  return configured && Number(expires) > Date.now() && equal(value, token(expires));
}

export async function login(input: string, secure: boolean) {
  if (!configured || !equal(input, password)) return false;
  (await cookies()).set(name, token(String(Date.now() + lifetime * 1000)), {
    httpOnly: true, sameSite: "strict", secure, path: "/admin", maxAge: lifetime,
  });
  return true;
}

export async function logout() {
  (await cookies()).set(name, "", { path: "/admin", maxAge: 0 });
}
