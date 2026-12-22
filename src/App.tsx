import { useEffect, useRef, useState } from "react";
import { fetchContent, getSession, logout } from "./api";
import { normalizeCfg } from "../shared/model.js";
import type { BuilderCfg, Content, Role } from "./types";
import { Builder } from "./pages/Builder";
import { Admin } from "./pages/Admin";
import { Help } from "./pages/Help";
import { Login } from "./pages/Login";

import { Action, Modal } from "./components/Controls";
import { Icon } from "./components/Icon";

type Route = "builder" | "admin";

const LS_KEY = "vema-presenter-cfg-v1";
const LEGACY_LS_KEY = "vema-poc-cfg-v1";

export default function App() {
  // undefined = ještě ověřuji, null = nepřihlášen
  const [role, setRole] = useState<Role | null | undefined>(undefined);
  const [content, setContent] = useState<Content | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [route, setRoute] = useState<Route>("builder");
  const [help, setHelp] = useState(false);
  const [reload, setReload] = useState(0);
  const [adminDirty, setAdminDirty] = useState(false);
  const [cfg, setCfgState] = useState<BuilderCfg>(() => {
    try {
      const raw = localStorage.getItem(LS_KEY) || localStorage.getItem(LEGACY_LS_KEY);
      return normalizeCfg(raw ? JSON.parse(raw) : {});
    } catch {
      return normalizeCfg();
    }
  });
  const [toast, setToast] = useState<{ msg: string; err?: boolean } | null>(null);
  const timer = useRef<number | null>(null);

  const notify = (msg: string, err = false) => {
    setToast({ msg, err });
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setToast(null), 4200);
  };

  const [storageError, setStorageError] = useState(false);
  const setCfg = (next: BuilderCfg) => {
    setCfgState(next);
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(next));
      localStorage.removeItem(LEGACY_LS_KEY);
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  };

  const navigate = (next: Route) => {
    if (route === "admin" && next !== "admin" && adminDirty) {
      const discard = window.confirm("V knihovně máte neuložené změny. Opravdu chcete stránku opustit?");
      if (!discard) return;
      setAdminDirty(false);
    }
    setToast(null);
    setRoute(next);
  };

  useEffect(() => {
    document.querySelector<HTMLElement>("main")?.focus({ preventScroll: true });
  }, [route]);

  useEffect(() => {
    getSession()
      .then((s) => setRole(s?.role ?? null))
      .catch(() => setRole(null));
    const onUnauthorized = () => { setContent(null); setRole(null); setHelp(false); setAdminDirty(false); setRoute("builder"); };
    window.addEventListener("vema:unauthorized", onUnauthorized);
    return () => window.removeEventListener("vema:unauthorized", onUnauthorized);
  }, []);

  useEffect(() => {
    if (!role) return;
    setError(null);
    let active = true;
    fetchContent().then(c => { if (active) setContent(c); })
      .catch(e => { if (active) setError(e.message || "Nepodařilo se načíst obsah."); });
    return () => { active = false; };
  }, [role, reload]);

  // Obchodník do administrace nesmí – kdyby tam zůstal po odhlášení admina.
  useEffect(() => {
    if (role === "user" && route === "admin") {
      setAdminDirty(false);
      setRoute("builder");
    }
  }, [role, route]);

  async function handleLogout() {
    if (route === "admin" && adminDirty && !window.confirm("V knihovně máte neuložené změny. Opravdu se chcete odhlásit?")) return;
    try { await logout(); } catch { notify("Odhlášení se nezdařilo. Zkuste to znovu.", true); return; }
    setAdminDirty(false);
    setToast(null);
    setRole(null);
    setContent(null);
    setRoute("builder");
  }

  if (role === undefined) {
    return <div className="empty" style={{ padding: 48 }}>Načítám…</div>;
  }
  if (role === null) {
    return <Login onLogin={setRole} />;
  }

  const isAdmin = role === "admin";

  return (
    <div className="app">
      <a className="skip" href="#workspace">Přejít na obsah</a>
      <header className="mast">
        <div className="brand"><img src="/brand/vema-logo.png" alt="Vema" /><span>Prezentér</span></div>
        <nav aria-label="Hlavní navigace">
          <button aria-current={route === "builder" ? "page" : undefined} onClick={() => navigate("builder")}><Icon name="presentation" size={18} />Generátor</button>
          {isAdmin && <button aria-current={route === "admin" ? "page" : undefined} onClick={() => navigate("admin")}><Icon name="library" size={18} />Knihovna obsahu</button>}
        </nav>
        <div className="account">
          <Action icon="help" label="Nápověda a klávesové zkratky" onClick={() => setHelp(true)} />
          <span><Icon name="person" />{isAdmin ? "Administrátor" : "Obchodník"}</span>
          <Action icon="logout" label="Odhlásit se" onClick={handleLogout} />
        </div>
      </header>
      <main id="workspace" tabIndex={-1}>
        {storageError && <p className="error" role="alert">Prohlížeč nedovolil uložit nastavení. Po zavření stránky se změny ztratí.</p>}
        {error ? <div className="blank" role="alert"><h1>Knihovnu se nepodařilo načíst</h1><p>{error}</p>
          <button className="btn" onClick={() => setReload(x => x + 1)}>Zkusit znovu</button></div>
          : !content ? <div className="blank" role="status">Načítám knihovnu…</div>
          : <>
            <div className="route" hidden={route !== "builder"}>
              <Builder content={content} setContent={setContent} cfg={cfg} setCfg={setCfg} notify={notify}
                active={route === "builder"} isAdmin={isAdmin} saved={!storageError} />
            </div>
            {route === "admin" && isAdmin && <Admin content={content} setContent={setContent} notify={notify} onDirtyChange={setAdminDirty} />}
          </>}
      </main>
      {help && <Modal title="Nápověda" close={() => setHelp(false)}><Help /></Modal>}
      {toast && <div role={toast.err ? "alert" : "status"} className="toast">{toast.msg}</div>}
    </div>
  );
}
