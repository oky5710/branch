import Link from "next/link";
import { BookCover } from "./book-cover";

export function Bookshelf({ books, selected }: {
  books: { name: string; count: number; coverId?: string | null }[];
  selected?: string;
}) {
  return <nav className="library" aria-label="카테고리별 책장">
    <div className="shelf">
      {books.map(({ name, count, coverId }) => (
        <Link key={name} href={selected === name ? "/" : "/?category=" + encodeURIComponent(name)}
          scroll={false} className="book" aria-current={selected === name ? "page" : undefined}
          aria-label={`${name} · 글 ${count}편`}>
          <BookCover name={name} url={coverId ? "/covers/" + coverId : undefined} />
          <span className="book-caption" aria-hidden="true">{name} <small>{count}편</small></span>
        </Link>
      ))}
    </div>
  </nav>;
}
