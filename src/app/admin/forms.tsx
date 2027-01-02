"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { Autosave, Post } from "@prisma/client";
import { BodyContent } from "../body-content";
import { RichEditor } from "./rich-editor";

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
    } finally {
      setPending(false);
    }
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

type EditorProps = {
  owner: string;
  autosave: Autosave | null;
  admin: boolean;
  post: Post | null;
  categories: string[];
};

export function Editor({ post, categories, admin, owner, autosave }: EditorProps) {
  const initial = autosave ?? post;
  const stale = !!autosave && !!post && autosave.baseVersion?.getTime() !== post.updatedAt.getTime();
  const [options, setOptions] = useState(categories);
  const [category, setCategory] = useState(initial?.category.trim() || (categories.includes("일상") ? "일상" : categories[0]));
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
  const [title, setTitle] = useState(initial?.title ?? "");
  const [content, setContent] = useState(initial?.content ?? "");
  const [preview, setPreview] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [slug, setSlug] = useState(initial?.slug ?? "");
  const [summary, setSummary] = useState(initial?.summary ?? "");
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState(autosave?.savedAt);
  const [saveError, setSaveError] = useState("");
  const snapshot = useRef({ autosaveId: autosave?.id ?? "", revision: autosave?.revision ?? 0 });
  const fields = { title, slug, category, summary, content };
  const signature = JSON.stringify(fields);
  const [lastSaved, setLastSaved] = useState(signature);
  const dirty = signature !== lastSaved;

  const save = useEffectEvent(async (shortcut = false) => {
    if (stale || pending || saving) return;
    if (uploading) {
      if (shortcut) setSaveError("사진 첨부가 끝난 뒤 다시 저장하세요.");
      return;
    }
    if (!dirty && (!shortcut || savedAt || post)) return;
    if (!dirty && !title && !content && !summary && !slug) return;
    snapshot.current.autosaveId ||= crypto.randomUUID();
    setSaving(true);
    setSaveError("");
    try {
      const result = await fetch("/admin/api", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...fields, ...snapshot.current, action: "autosave", owner,
          id: post?.id, version: post?.updatedAt }),
        signal: AbortSignal.timeout(30000),
      });
      const data = await result.json();
      if (!result.ok) {
        setSaveError(data.message || "자동 저장에 실패했습니다.");
        return;
      }
      snapshot.current.revision = data.revision;
      setLastSaved(signature);
      setSavedAt(new Date(data.savedAt));
      if (!post && data.revision === 1) {
        window.history.replaceState(null, "", "/admin?edit=new&draft=" + snapshot.current.autosaveId);
      }
    } catch {
      setSaveError("자동 저장에 실패했습니다. 연결을 확인한 뒤 임시저장해 주세요.");
    } finally {
      setSaving(false);
    }
  });
  useEffect(() => {
    const timer = window.setInterval(() => void save(), 5 * 60 * 1000);
    function handleKey(event: KeyboardEvent) {
      if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey || event.key.toLowerCase() !== "s") return;
      event.preventDefault();
      if (!event.repeat) void save(true);
    }
    window.addEventListener("keydown", handleKey, true);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("keydown", handleKey, true);
    };
  }, []);

  const status = saving ? "자동 저장 중…" : dirty ? "변경됨 · 5분마다 자동 저장"
    : savedAt ? "자동 저장됨 · " + savedAt.toLocaleTimeString("ko-KR", { timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit" })
    : "5분마다 자동 저장";
  return <form className="admin" onSubmit={e => {
    e.preventDefault();
    if (uploading || saving || pending || stale) return;
    const action = (e.nativeEvent as SubmitEvent).submitter?.getAttribute("value");
    if (!action || (action === "delete" && !confirm("이 글을 영구 삭제할까요?"))) return;
    if (action === "draft" && post?.publishedAt && !confirm("발행을 취소하고 초안으로 돌릴까요?")) return;
    submit({ ...fields, ...snapshot.current, owner, action,
      id: post?.id, version: post?.updatedAt });
  }}>
    <div className="tools"><a href="/admin">← 글 관리</a>
      <small role="status">{status} · ⌘S / Ctrl+S</small>
      {savedAt && <button type="button" disabled={saving || pending || uploading} onClick={() => {
        if (confirm("자동 저장본과 현재 편집 내용을 버릴까요?")) {
          submit({ ...snapshot.current, owner, id: post?.id, action: "discard" },
            post ? "/admin?edit=" + post.id : "/admin");
        }
      }}>자동 저장본 버리기</button>}
      <button type="button" aria-pressed={preview} onClick={() => setPreview(!preview)}>
        {preview ? "미리보기 닫기" : "미리보기"}
      </button>
    </div>
    {stale && <p role="alert">원본이 변경되었습니다. 필요한 내용을 복사한 다음 자동 저장본을 버리고 원본을 다시 열어주세요.</p>}
    {saveError && <p role="alert">{saveError}</p>}
    <fieldset disabled={pending || uploading}>
      <input aria-label="제목" className="title" placeholder="제목을 입력하세요" value={title} onChange={e => setTitle(e.target.value)} />
      <div className="columns">
        <div>
          <label htmlFor="category">카테고리</label>
          <div className="category-controls">
            <select id="category" name="category" value={category} onChange={e => setCategory(e.target.value)}>
              {options.map(name => <option key={name}>{name}</option>)}
            </select>
            {admin && <button type="button" aria-expanded={newName !== null}
              onClick={() => setNewName(newName === null ? "" : null)}>
              {newName === null ? "＋ 추가" : "취소"}
            </button>}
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
        <label>글 주소<input name="slug" value={slug} onChange={e => setSlug(e.target.value)} readOnly={!!post} placeholder="비워두면 자동 생성" /></label>
      </div>
      <label>요약<input name="summary" value={summary} onChange={e => setSummary(e.target.value)} placeholder="목록에 표시할 한 줄" /></label>
      <div className="tools"><span>본문</span><small>사진을 끌어놓거나 붙여넣으세요 · 장당 최대 10MB</small></div>
      <div className={preview ? "columns" : ""}>
        <RichEditor content={content} onChange={setContent} uploading={uploading} setUploading={setUploading} />
        {preview && <section className="preview"><h1>{title}</h1><BodyContent content={content} /></section>}
      </div>
      {error && <p role="alert">{error}</p>}
      <fieldset className="tools" disabled={saving || stale}>
        <button hidden value={post?.publishedAt ? "keep" : "draft"}>저장</button>
        <div style={{marginRight:"auto"}}>{admin && post && <button className="danger" value="delete">삭제</button>}</div>
        <button value="draft">{post?.publishedAt ? "초안으로 전환" : "임시저장"}</button>
        {post?.publishedAt && <button value="keep">수정 저장</button>}
        {!post?.publishedAt || post.publishedAt > new Date() ? <button className="primary" value="publish">지금 발행</button> : null}
      </fieldset>
    </fieldset>
  </form>;
}
