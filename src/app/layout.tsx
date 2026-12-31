import Link from "next/link";
import "./globals.css";

export const metadata = {
  title: { default: "branch — 글 모음", template: "%s | branch" },
  description: "일상에서 건져 올린 산문과 짧은 이야기",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body>
        <header>
          <Link href="/" className="logo">branch<span>✳</span></Link>
          <Link href="/#posts">글 모음</Link>
        </header>
        <main>{children}</main>
        <footer>© branch <Link href="/admin">글 관리</Link></footer>
      </body>
    </html>
  );
}
