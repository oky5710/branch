import { viewer } from "./admin/session";
import { siteDescription, siteUrl } from "@/lib/seo";
import Link from "next/link";
import "@fontsource-variable/noto-serif-kr";
import "./globals.css";

export const metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: "branch — 일상의 산문과 짧은 이야기", template: "%s | branch" },
  description: siteDescription,
};

export default async function Layout({ children }: { children: React.ReactNode }) {
  const user = await viewer();
  return (
    <html lang="ko">
      <body>
        <header>
          <Link href="/" className="logo">branch<span>✳</span></Link>
          <nav>
            <Link href="/#posts">글 모음</Link>
            {user ? <Link href="/admin">{user.admin ? "글 관리" : "내 글"}</Link> : <Link href="/account">로그인</Link>}
          </nav>
        </header>
        <main>{children}</main>
        <footer>© branch {!user && <Link href="/admin">관리자 로그인</Link>}</footer>
      </body>
    </html>
  );
}
