import "./bookshelf.css";

export function BookCover({ name, url }: { name: string; url?: string }) {
  return <span className="book-cover" role="img" aria-label={name}
    style={url ? { backgroundImage: `url("${url}")` } : undefined}>
    {!url && <span className={name.length > 12 ? "book-title long" : "book-title"}>{name}</span>}
  </span>;
}
