"use client";

import { useEffect, useRef, useState } from "react";
import { BookCover } from "../../book-cover";

type Category = { name: string; coverId: string | null };

export function CategoryEditor({ categories }: { categories: Category[] }) {
  const [current, setCurrent] = useState<Category | null>(categories[0] ?? null);
  const [items, setItems] = useState(categories);
  const [name, setName] = useState(current?.name ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState("");
  const [remove, setRemove] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const preview = file ? url : !remove && current?.coverId ? "/covers/" + current.coverId : undefined;
  const changed = !!file || remove || name !== (current?.name ?? "");

  useEffect(() => {
    return () => { if (url) URL.revokeObjectURL(url); };
  }, [url]);

  function choose(item: Category | null) {
    setCurrent(item);
    setName(item?.name ?? "");
    setFile(null);
    setUrl("");
    setRemove(false);
    setError("");
    setMessage("");
  }

  async function save() {
    const body = new FormData();
    body.set("name", name);
    body.set("original", current?.name ?? "");
    body.set("previousCover", current?.coverId ?? "");
    if (file) body.set("cover", file);
    if (remove) body.set("remove", "true");
    setPending(true);
    setError("");
    setMessage("");
    try {
      const result = await fetch("/admin/categories/api", { method: "POST", body });
      if (result.status === 413) return setError("업로드 가능한 크기를 초과했습니다.");
      const data = await result.json();
      if (!result.ok) return setError(data.message);
      const next = { name: data.name, coverId: data.coverId };
      setItems([...items.filter(item => item.name !== current?.name), next].sort((a,b) => a.name.localeCompare(b.name,"ko")));
      choose(next);
      setMessage("저장했습니다.");
    } catch {
      setError("저장하지 못했습니다. 연결을 확인하고 다시 시도하세요.");
    } finally {
      setPending(false);
    }
  }

  return <form onSubmit={e => { e.preventDefault(); void save(); }}>
    <fieldset disabled={pending} className="cover-layout">
      <div className="cover-preview">
        <BookCover name={name.trim() || "카테고리 이름"} url={preview} />
        <small>책 표지 미리보기</small>
      </div>
      <div>
        <label>편집할 카테고리
          <select value={current?.name ?? ""} onChange={e => {
            if (changed && !confirm("저장하지 않은 변경 사항을 버릴까요?")) return;
            choose(items.find(item => item.name === e.target.value) ?? null);
          }}>
            <option value="">＋ 새 카테고리</option>
            {items.map(item => <option key={item.name}>{item.name}</option>)}
          </select>
        </label>
        <label>카테고리 이름<input required maxLength={50} value={name} placeholder="예: 여행 기록"
          onChange={e => { setName(e.target.value); setMessage(""); }} /></label>
        <h2>책 표지 이미지 <small>선택 사항</small></h2>
        <p>권장 크기 <strong>800 × 1,150px</strong> (16:23) · JPG, PNG, WebP · 최대 10MB</p>
        <p>가운데를 기준으로 표지를 채워 가장자리가 잘릴 수 있어요. 사진이 없으면 보라색 표지에 흰색으로 이름을 표시합니다.</p>
        <input type="file" hidden ref={input} accept="image/jpeg,image/png,image/webp" onChange={e => {
          const next = e.target.files?.[0];
          e.target.value = "";
          if (!next) return;
          setMessage("");
          if (next.size > 10 * 1024 * 1024 || !["image/jpeg","image/png","image/webp"].includes(next.type))
            return setError("10MB 이하의 JPG, PNG, WebP 이미지를 선택하세요.");
          setError("");
          setUrl(URL.createObjectURL(next));
          setFile(next);
          setRemove(false);
        }} />
        <div className="tools">
          <button type="button" onClick={() => input.current?.click()}>{preview ? "이미지 변경" : "이미지 선택"}</button>
          {preview && <button type="button" onClick={() => {
            setFile(null); setUrl(""); setRemove(!!current?.coverId); setError(""); setMessage("");
          }}>표지 제거</button>}
        </div>
        <p>공개한 글이 있는 카테고리만 홈 책장에 표시됩니다.</p>
        {error && <p role="alert">{error}</p>}
        <div className="tools">
          <span role="status">{message}</span>
          <button type="button" onClick={() => choose(current)}>초기화</button>
          <button className="primary" disabled={!changed || !name.trim()}>{pending ? "저장 중…" : "저장"}</button>
        </div>
      </div>
    </fieldset>
  </form>;
}
