"use client";

import { AnimatePresence, motion } from "motion/react";
import { Indicator, prefersReduced, timing, useReduced } from "./components/Motion";
import { useEffect, useRef, useState } from "react";
import { fetchContent, getSession, logout } from "./api";
import { normalizeCfg } from "../shared/model.js";
import type { BuilderCfg, Content, Role } from "./types";
import { Builder } from "./pages/Builder";
import { Admin } from "./pages/Admin";
import { Help } from "./pages/Help";
import { Login } from "./pages/Login";

import { Action, Modal, useConfirm } from "./components/Controls";
import { Icon } from "./components/Icon";

type Route = "builder" | "admin";
type RouteTransition = { from: Route; to: Route; dir: 1 | -1 };

const LS_KEY = "vema-presenter-cfg-v1";
const LEGACY_LS_KEY = "vema-poc-cfg-v1";

export default function App() {
  const reduced = useReduced();
  const confirm = useConfirm();
  // undefined = ještě ověřuji, null = nepřihlášen
  const [role, setRole] = useState<Role | null | undefined>(undefined);
  const [content, setContent] = useState<Content | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [route, setRoute] = useState<Route>("builder");
  const [routeTransition, setRouteTransition] = useState<RouteTransition | null>(null);
  const routeTimer = useRef<number | null>(null);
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

  function clearRouteTransition() {
    if (routeTimer.current) window.clearTimeout(routeTimer.current);
    routeTimer.current = null;
    setRouteTransition(null);
  }

  const navigate = async (next: Route) => {
    if (route === "admin" && next !== "admin" && adminDirty) {
      const discard = await confirm({
        title: "Opustit knihovnu?",
        message: "V knihovně máte neuložené změny. Opravdu chcete stránku opustit?",
        confirmLabel: "Opustit",
        danger: true,
      });
      if (!discard) return;
      setAdminDirty(false);
    }
    setToast(null);
    if (next === route) return;
    clearRouteTransition();
    const dir = next === "admin" ? 1 : -1;
    setRoute(next);
    if (!prefersReduced()) {
      setRouteTransition({ from: route, to: next, dir });
      routeTimer.current = window.setTimeout(() => {
        routeTimer.current = null;
        setRouteTransition(null);
      }, 430);
    }
  };

  useEffect(() => {
    document.querySelector<HTMLElement>("main")?.focus({ preventScroll: true });
  }, [route]);

  useEffect(() => {
    getSession()
      .then((s) => setRole(s?.role ?? null))
      .catch(() => setRole(null));
    const onUnauthorized = () => { setContent(null); setRole(null); setHelp(false); setAdminDirty(false); clearRouteTransition(); setRoute("builder"); };
    window.addEventListener("vema:unauthorized", onUnauthorized);
    return () => {
      window.removeEventListener("vema:unauthorized", onUnauthorized);
      if (routeTimer.current) window.clearTimeout(routeTimer.current);
    };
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
      setRouteTransition(null);
      setRoute("builder");
    }
  }, [role, route]);

  async function handleLogout() {
    if (route === "admin" && adminDirty && !(await confirm({
      title: "Odhlásit se?",
      message: "V knihovně máte neuložené změny. Opravdu se chcete odhlásit?",
      confirmLabel: "Odhlásit se",
      danger: true,
    }))) return;
    try { await logout(); } catch { notify("Odhlášení se nezdařilo. Zkuste to znovu.", true); return; }
    setAdminDirty(false);
    setToast(null);
    setRole(null);
    setContent(null);
    clearRouteTransition();
    setRoute("builder");
  }

  if (role === undefined) {
    return <div className="empty" style={{ padding: 48 }}>Načítám…</div>;
  }
  if (role === null) {
    return <Login onLogin={setRole} />;
  }

  const isAdmin = role === "admin";
  const showBuilder = route === "builder" || routeTransition?.from === "builder";
  const showAdmin = isAdmin && (route === "admin" || routeTransition?.from === "admin");
  const builderClass = routeTransition?.from === "builder" ? " route-leaving" : routeTransition?.to === "builder" ? " route-entering" : "";
  const adminClass = routeTransition?.from === "admin" ? "route-leaving" : routeTransition?.to === "admin" ? "route-entering" : "";

  return (
    <div className="app">
      <a className="skip" href="#workspace">Přejít na obsah</a>
      <header className="mast">
        <div className="brand"><img src="/brand/vema-logo.png" alt="Vema" /><span>Prezentér</span></div>
        <nav aria-label="Hlavní navigace">
          <button aria-current={route === "builder" ? "page" : undefined} onClick={() => navigate("builder")}><Icon name="presentation" size={18} />Generátor{route === "builder" && <Indicator group="main" />}</button>
          {isAdmin && <button aria-current={route === "admin" ? "page" : undefined} onClick={() => navigate("admin")}><Icon name="library" size={18} />Knihovna obsahu{route === "admin" && <Indicator group="main" />}</button>}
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
          : <div className="route-stage" data-dir={routeTransition?.dir ?? 0}>
            <div className={"route" + builderClass} hidden={!showBuilder}>
              <Builder content={content} setContent={setContent} cfg={cfg} setCfg={setCfg} notify={notify}
                active={route === "builder"} isAdmin={isAdmin} saved={!storageError} />
            </div>
            {showAdmin && <Admin className={adminClass} content={content} setContent={setContent} notify={notify} onDirtyChange={setAdminDirty} />}
          </div>}
      </main>
      <Modal open={help} title="Nápověda" close={() => setHelp(false)}><Help /></Modal>
      <AnimatePresence mode="wait">
        {toast && <motion.div key={toast.msg} role={toast.err ? "alert" : "status"} className="toast"
          initial={reduced ? false : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }} transition={timing.enter}
          exit={{ opacity: 0, y: reduced ? 0 : 8, transition: reduced ? { duration: 0 } : timing.exit }}>
          {toast.msg}
        </motion.div>}
      </AnimatePresence>
    </div>
  );
}
