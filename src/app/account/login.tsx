"use client";

import Script from "next/script";
import { useRef, useState } from "react";

type GoogleIdentity = {
  initialize: (options: { client_id: string; callback: (result: { credential: string }) => void }) => void;
  renderButton: (element: HTMLElement, options: { locale: string; size: string }) => void;
};

export function Login({ clientId, allowSignup }: { clientId?: string; allowSignup: boolean }) {
  const googleButton = useRef<HTMLDivElement>(null);
  const [signup, setSignup] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function submit(data: object) {
    setError("");
    setPending(true);
    try {
      const res = await fetch("/account/api", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
      });
      if (res.ok) return window.location.replace("/admin");
      setError((await res.json()).message);
    } catch {
      setError("요청을 처리할 수 없습니다. 다시 시도하세요.");
    }
    setPending(false);
  }

  return <section className="account">
    <h1>{signup ? "회원가입" : "로그인"}</h1>
    <p>{allowSignup ? "나만의 글을 쓰고 관리하세요." : "기존 회원만 로그인할 수 있습니다."}</p>
    {clientId && <>
      <Script src="https://accounts.google.com/gsi/client" onReady={() => {
        const api = (window as Window & { google?: { accounts: { id: GoogleIdentity } } }).google?.accounts.id;
        if (!api || !googleButton.current) return;
        api.initialize({ client_id: clientId, callback: ({ credential }) => submit({ action: "google", credential }) });
        api.renderButton(googleButton.current, { locale: "ko", size: "large" });
      }} onError={() => setError("Google 로그인을 불러오지 못했습니다.")} />
      <div ref={googleButton} inert={pending} />
      <small>또는 이메일로 계속하기</small>
    </>}
    <form onSubmit={e => {
      e.preventDefault();
      const data = new FormData(e.currentTarget);
      if (signup && data.get("password") !== data.get("repeat")) return setError("비밀번호가 일치하지 않아요.");
      submit({ action: signup ? "signup" : "login", email: data.get("email"), password: data.get("password") });
    }}>
      <label>이메일<input name="email" type="email" autoComplete="username" maxLength={254} required /></label>
      <label>비밀번호<input type="password" name="password" placeholder="10자 이상" autoComplete={signup ? "new-password" : "current-password"} minLength={10} maxLength={128} required /></label>
      {signup && <label>비밀번호 확인<input type="password" name="repeat" autoComplete="new-password" required /></label>}
      {error && <p role="alert">{error}</p>}
      <button disabled={pending}>{signup ? "가입하고 글쓰기" : "로그인"}</button>
    </form>
    {allowSignup && <button disabled={pending} onClick={() => { setSignup(!signup); setError(""); }}>
      {signup ? "이미 계정이 있어요 · 로그인" : "처음 오셨나요? 회원가입"}
    </button>}
  </section>;
}
