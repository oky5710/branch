import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/lib/posts";
import { viewer } from "../session";
import { CategoryEditor } from "./editor";
import "../admin.css";
import "./categories.css";

export const metadata = { title: "카테고리 관리", robots: { index: false } };

export default async function Categories() {
  if (!(await viewer())?.admin) redirect("/admin");
  const categories = await db.category.findMany({ select: { name: true, coverId: true } });
  categories.sort((a,b) => a.name.localeCompare(b.name, "ko"));
  return <section className="admin categories">
    <Link href="/admin">← 글 관리</Link>
    <h1>카테고리 관리</h1>
    <CategoryEditor categories={categories} />
  </section>;
}
