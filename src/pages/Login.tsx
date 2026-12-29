import { useState, type FormEvent } from "react";
import { login } from "../api";
import type { Role } from "../types";
import { Icon } from "../components/Icon";
import { SwapText } from "../components/SwapText";
import { CollapseAlert } from "../components/Motion";

export function Login({ onLogin }: { onLogin: (role: Role) => void }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try { onLogin((await login(password)).role); }
    catch (err) { setError((err as Error).message); }
    finally { setBusy(false); }
  }
  return <main className="login">
    <form className="stack" onSubmit={submit}>
      <div className="brand"><img src="/brand/vema-logo.png" alt="Vema" /><span>Prezentér</span></div>
      <h1>Přihlášení</h1>
      <label>Heslo
        <input type="password" autoComplete="current-password" id="pw" required autoFocus
          aria-invalid={!!error} aria-describedby={error ? "login-error" : undefined}
          value={password} onChange={e => { setPassword(e.target.value); setError(""); }} />
      </label>
      <CollapseAlert show={!!error}><p className="error" id="login-error" role="alert">{error}</p></CollapseAlert>
      <button className="btn primary" disabled={busy}>
        <SwapText textKey={busy ? "busy" : "idle"} resize>
          {busy ? <><span className="spinner" />Přihlašuji…</> : <>Přihlásit se<Icon name="arrow-right" /></>}
        </SwapText>
      </button>
    </form>
  </main>;
}
