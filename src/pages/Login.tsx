import { useState, type FormEvent } from "react";
import { login } from "../api";
import type { Role } from "../types";
import { Icon } from "../components/Icon";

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
      {error && <p className="error" id="login-error" role="alert">{error}</p>}
      <button className="btn primary" disabled={busy}>{busy ? "Přihlašuji…" : "Přihlásit se"}{busy ? <span className="spinner" /> : <Icon name="arrow-right" />}</button>
    </form>
  </main>;
}
