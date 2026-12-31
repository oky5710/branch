"use client";

import { useRef, useState } from "react";
import type { Post } from "@prisma/client";
import Markdown from "react-markdown";

function useSubmit() {
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  async function submit(data: object, destination: string | (() => void) = "/admin") {
    setPending(true);
    setError("");
    try {
      const result = await fetch("/admin/api", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
      });
      if (result.ok) {
        if (typeof destination === "function") destination();
        else window.location.replace(destination);
        return;
      }
      setError((await result.json()).message);
    } catch {
      setError("요청을 처리하지 못했어요. 연결을 확인하고 다시 시도하세요.");
    }
    setPending(false);
  }
  return { error, pending, submit };
}

export function Session({ action }: { action: "login" | "logout" }) {
  const { error, pending, submit } = useSubmit();
  const signingIn = action === "login";
  return <form className={signingIn ? "admin login" : ""} onSubmit={e => {
    e.preventDefault();
    submit({ action, password: new FormData(e.currentTarget).get("password") },
      signingIn ? window.location.href : "/admin");
  }}>
    {signingIn && <>
      <small>BRANCH / ADMIN</small><h2>관리자 로그인</h2>
      <label>비밀번호<input required type="password" autoComplete="current-password" name="password" /></label>
    </>}
    <button className={signingIn ? "primary" : ""} disabled={pending}>{signingIn ? "로그인" : "로그아웃"}</button>
    {error && <p role="alert">{error}</p>}
  </form>;
}

export function Editor({ post, categories }: { post: Post | null; categories: string[] }) {
  const [options, setOptions] = useState(categories);
  const [category, setCategory] = useState(post?.category.trim() || "일상");
  const [newName, setNewName] = useState<string | null>(null);
  function addCategory() {
    const name = newName?.trim();
    if (!name || pending) return;
    submit({ action: "addCategory", category: name }, () => {
      setOptions(current => [...new Set([...current, name])].sort((a, b) => a.localeCompare(b, "ko")));
      setCategory(name);
      setNewName(null);
    });
  }
  const { error, pending, submit } = useSubmit();
  const [title, setTitle] = useState(post?.title ?? "");
  const [content, setContent] = useState(post?.content ?? "");
  const [preview, setPreview] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  function insertImage() {
    const url = window.prompt("이미지 주소 (https:// 또는 /로 시작)");
    if (!url) return;
    if (!/^(https:\/\/|\/(?!\/))[^\s<>\\]+$/.test(url)) return window.alert("이미지 주소를 확인하세요.");
    const alt = window.prompt("이미지 설명", "사진");
    if (alt === null) return;
    const input = area.current!;
    const start = input.selectionStart;
    const image = `\n\n![${alt.replace(/[\[\]\\]/g, "")}](<${url}>)\n\n`;
    setContent(content.slice(0, start) + image + content.slice(input.selectionEnd));
    requestAnimationFrame(() => {
      input.focus();
      input.setSelectionRange(start + image.length, start + image.length);
    });
  }
  return <form className="admin" onSubmit={e => {
    e.preventDefault();
    const action = (e.nativeEvent as SubmitEvent).submitter?.getAttribute("value");
    if (!action || (action === "delete" && !confirm("이 글을 영구 삭제할까요?"))) return;
    if (action === "draft" && post?.publishedAt && !confirm("발행을 취소하고 초안으로 돌릴까요?")) return;
    submit({ ...Object.fromEntries(new FormData(e.currentTarget)), action, title, content,
      id: post?.id, version: post?.updatedAt });
  }}>
    <div className="tools"><a href="/admin">← 글 관리</a>
      <button type="button" aria-pressed={preview} onClick={() => setPreview(!preview)}>
        {preview ? "미리보기 닫기" : "미리보기"}
      </button>
    </div>
    <fieldset disabled={pending}>
      <input aria-label="제목" className="title" placeholder="제목을 입력하세요" value={title} onChange={e => setTitle(e.target.value)} />
      <div className="columns">
        <div>
          <label htmlFor="category">카테고리</label>
          <div className="category-controls">
            <select id="category" name="category" value={category} onChange={e => setCategory(e.target.value)}>
              {options.map(name => <option key={name}>{name}</option>)}
            </select>
            <button type="button" aria-expanded={newName !== null}
              onClick={() => setNewName(newName === null ? "" : null)}>
              {newName === null ? "＋ 추가" : "취소"}
            </button>
          </div>
          {newName !== null && <div className="category-controls">
            <input autoFocus aria-label="새 카테고리 이름" placeholder="새 카테고리 이름" maxLength={50}
              value={newName} onChange={e => setNewName(e.target.value)}
              onKeyDown={e => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  if (!e.nativeEvent.isComposing) addCategory();
                }
                if (e.key === "Escape") setNewName(null);
              }} />
            <button type="button" className="primary" disabled={!newName.trim()} onClick={addCategory}>추가 후 선택</button>
          </div>}
        </div>
        <label>글 주소<input name="slug" defaultValue={post?.slug} readOnly={!!post} placeholder="비워두면 자동 생성" /></label>
      </div>
      <label>요약<input name="summary" defaultValue={post?.summary} placeholder="목록에 표시할 한 줄" /></label>
      <div className="tools"><label htmlFor="content">본문 · Markdown</label>
        <button type="button" onClick={insertImage}>＋ 이미지 주소</button></div>
      <div className={preview ? "columns" : ""}>
        <textarea id="content" ref={area} placeholder="이야기를 시작하세요…" value={content} onChange={e => setContent(e.target.value)} />
        {preview && <section className="preview"><h1>{title}</h1><div className="prose"><Markdown>{content}</Markdown></div></section>}
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="tools">
        <button hidden value={post?.publishedAt ? "keep" : "draft"}>저장</button>
        <div style={{marginRight:"auto"}}>{post && <button className="danger" value="delete">삭제</button>}</div>
        <button value="draft">{post?.publishedAt ? "초안으로 전환" : "임시저장"}</button>
        {post?.publishedAt && <button value="keep">수정 저장</button>}
        {!post?.publishedAt || post.publishedAt > new Date() ? <button className="primary" value="publish">지금 발행</button> : null}
      </div>
    </fieldset>
  </form>;
}
