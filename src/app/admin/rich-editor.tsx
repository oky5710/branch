"use client";

import { useRef, useState } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Image from "@tiptap/extension-image";
import { TableKit } from "@tiptap/extension-table";
import { Markdown } from "@tiptap/markdown";

type Props = {
  content: string;
  onChange: (value: string) => void;
  uploading: boolean;
  setUploading: (value: boolean) => void;
};

export function RichEditor({ content, onChange, uploading, setUploading }: Props) {
  const picker = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  const html = content.startsWith("<div data-branch>");
  const editor = useEditor({
    immediatelyRender: false,
    shouldRerenderOnTransaction: true,
    extensions: [
      StarterKit.configure({ link: { openOnClick: false }, heading: { levels: [2, 3] } }),
      Image.configure({
        resize: {
          enabled: true,
          directions: ["top-left", "top-right", "bottom-left", "bottom-right"],
          minWidth: 48, minHeight: 32, alwaysPreserveAspectRatio: true,
        },
      }),
      TableKit, Markdown,
    ],
    content: html ? content.slice(17, -6) : content,
    contentType: html ? "html" : "markdown",
    onUpdate: ({ editor }) => onChange(editor.isEmpty ? "" : "<div data-branch>" + editor.getHTML() + "</div>"),
    editorProps: {
      attributes: { role: "textbox", "aria-label": "본문", "aria-multiline": "true", lang: "ko" },
      handlePaste(_, event) {
        const files = event.clipboardData?.files;
        if (!files?.length) return false;
        void upload(Array.from(files));
        return true;
      },
      handleDrop(view, event, _slice, moved) {
        const files = event.dataTransfer?.files;
        if (moved || !files?.length) return false;
        const pos = view.posAtCoords({ left: event.clientX, top: event.clientY });
        void upload(Array.from(files), pos?.pos);
        return true;
      },
    },
  });

  function insertPhoto(src: string, alt: string) {
    if (!editor || editor.isDestroyed) return;
    editor.chain().focus().setTextSelection(editor.state.selection.to)
      .insertContent([{ type: "image", attrs: { src, alt } }, { type: "paragraph" }]).run();
  }

  async function upload(files: File[], position?: number) {
    if (!editor || uploading || !files.length) return;
    if (position !== undefined) editor.commands.setTextSelection(position);
    setError("");
    setUploading(true);
    try {
      for (const file of files) {
        if (file.size > 10 * 1024 * 1024) throw Error("사진 한 장당 10MB까지 첨부할 수 있어요.");
        const response = await fetch("/admin/images", { method: "POST", body: file });
        if (response.status === 401) throw Error("새 탭에서 다시 로그인한 뒤 첨부하세요.");
        if (response.status === 413) throw Error("서버의 업로드 크기 제한을 초과했습니다.");
        if (response.status === 415) throw Error("JPG, PNG, WebP 정지 이미지를 선택하세요.");
        if (!response.ok) throw Error("사진을 첨부하지 못했습니다.");
        const { url } = await response.json();
        insertPhoto(url, file.name.replace(/\.[^.]+$/, ""));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "연결을 확인하고 다시 시도하세요.");
    } finally {
      setUploading(false);
      requestAnimationFrame(() => editor.commands.focus());
    }
  }

  if (!editor) return <p>편집기를 열고 있습니다…</p>;
  function link(image: boolean) {
    if (!editor) return;
    const url = window.prompt(image ? "이미지 주소" : "링크 주소", editor.getAttributes("link").href || "https://");
    if (url === null) return;
    if (!url && !image) return editor.chain().focus().extendMarkRange("link").unsetLink().run();
    if (!/^(https:\/\/|\/(?!\/))[^\s<>\\]+$/.test(url)) return setError("주소를 확인하세요.");
    setError("");
    if (image) insertPhoto(url, "사진");
    else if (editor.state.selection.empty && !editor.isActive("link")) {
      editor.chain().focus().insertContent({ type: "text", text: url, marks: [{ type: "link", attrs: { href: url } }] }).run();
    } else editor.chain().focus().extendMarkRange("link").setLink({ href: url }).run();
  }

  const run = () => editor.chain().focus();
  const button = (label: string, command: () => unknown, mark?: string) =>
    <button type="button" onClick={command} aria-pressed={mark ? editor.isActive(mark) : undefined}>{label}</button>;

  return <div className="writing" inert={uploading}>
    <div className="format-bar" role="group" aria-label="본문 서식" onMouseDown={e => e.preventDefault()}>
      <input hidden ref={picker} type="file" multiple accept="image/jpeg,image/png,image/webp"
        onChange={e => { void upload(Array.from(e.target.files ?? [])); e.target.value = ""; }} />
      <button type="button" className="primary" onClick={() => picker.current?.click()}>
        {uploading ? "첨부 중…" : "＋ 사진 첨부"}
      </button>
      <button type="button" disabled={editor.isActive("table")}
        onClick={() => run().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}>＋ 표</button>
      {button("소제목", () => run().toggleHeading({ level: 2 }).run(), "heading")}
      {button("굵게", () => run().toggleBold().run(), "bold")}
      {button("기울임", () => run().toggleItalic().run(), "italic")}
      {button("밑줄", () => run().toggleUnderline().run(), "underline")}
      {button("인용", () => run().toggleBlockquote().run(), "blockquote")}
      {button("• 목록", () => run().toggleBulletList().run(), "bulletList")}
      {button("1. 목록", () => run().toggleOrderedList().run(), "orderedList")}
      {button("링크", () => link(false), "link")}
      {button("이미지 주소", () => link(true))}
      {button("실행 취소", () => run().undo().run())}
      {button("다시 실행", () => run().redo().run())}
    </div>
    {editor.isActive("table") && <div className="format-bar" role="group" aria-label="표 편집" onMouseDown={e => e.preventDefault()}>
      {button("아래 행 추가", () => run().addRowAfter().run())}
      {button("오른쪽 열 추가", () => run().addColumnAfter().run())}
      {button("셀 병합·분리", () => run().mergeOrSplit().run())}
      {button("행 삭제", () => run().deleteRow().run())}
      {button("열 삭제", () => run().deleteColumn().run())}
      {button("표 삭제", () => run().deleteTable().run())}
    </div>}
    {editor.isActive("image") && <div className="format-bar">
      <small>모서리를 드래그해 크기를 조절하세요.</small>
      {button("사진 설명 수정", () => {
        const alt = prompt("사진 설명", editor.getAttributes("image").alt);
        if (alt !== null) run().updateAttributes("image", { alt }).run();
      })}
      {button("사진 제거", () => run().deleteSelection().run())}
    </div>}
    {error && <p role="alert">{error}</p>}
    <EditorContent editor={editor} />
  </div>;
}
