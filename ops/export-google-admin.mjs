// Print SQL for one verified local Google administrator. Never export sessions or passwords.
import { PrismaClient } from "@prisma/client";

const email = process.argv[2]?.trim().toLowerCase();
if (!email || !["127.0.0.1", "localhost", "[::1]"].includes(new URL(process.env.DATABASE_URL).hostname)) {
  throw new Error("로컬 DB와 대상 이메일을 확인하세요.");
}
const db = new PrismaClient();
try {
  const member = await db.member.findUniqueOrThrow({
    where: { email }, select: { googleSub: true, isAdmin: true },
  });
  if (!member.isAdmin || !member.googleSub) throw new Error("Google 관리자 계정만 이전할 수 있습니다.");
  const quote = value => "'" + value.replaceAll("'", "''") + "'";
  console.log(`SET standard_conforming_strings = on;
INSERT INTO "Member" ("id", "email", "googleSub", "isAdmin")
VALUES (gen_random_uuid()::text, ${quote(email)}, ${quote(member.googleSub)}, true)
ON CONFLICT ("email") DO UPDATE SET "isAdmin" = true
WHERE "Member"."googleSub" = EXCLUDED."googleSub" AND "Member"."passwordHash" IS NULL
RETURNING "email", "isAdmin";`);
} finally {
  await db.$disconnect();
}
