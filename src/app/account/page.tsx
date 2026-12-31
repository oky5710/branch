import { redirect } from "next/navigation";
import { viewer } from "../admin/session";
import { Login } from "./login";

export const metadata = { title: "회원 로그인", robots: { index: false } };

export default async function Account() {
  if (await viewer()) redirect("/admin");
  return <Login allowSignup={process.env.EMAIL_SIGNUP_ENABLED === "true"} clientId={process.env.GOOGLE_CLIENT_ID} />;
}
