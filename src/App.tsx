"use client";

import { AnimatePresence, motion } from "motion/react";
import { CollapseAlert, Indicator, MotionStill, prefersReduced, timing, useReduced } from "./components/Motion";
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
const ROUTE_TRANSITION_MS = 400; // matches .route-leaving 140ms + .route-entering delay 140ms + 260ms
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
      }, ROUTE_TRANSITION_MS);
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

  const isAdmin = role === "admin";
  const showBuilder = role !== null && role !== undefined && (route === "builder" || routeTransition?.from === "builder");
  const showAdmin = isAdmin && (route === "admin" || routeTransition?.from === "admin");
  const builderClass = routeTransition?.from === "builder" ? " route-leaving" : routeTransition?.to === "builder" ? " route-entering" : "";
  const adminClass = routeTransition?.from === "admin" ? "route-leaving" : routeTransition?.to === "admin" ? "route-entering" : "";
  const loading = role === undefined || (role !== null && !error && !content);
  const ready = role !== null && role !== undefined && !!content && !error;

  const accountHeader = <header className="mast">
    <div className="brand"><img src="/brand/vema-logo.png" alt="Vema" /><span>Prezentér</span></div>
    {ready && <nav aria-label="Hlavní navigace">
      <button aria-current={route === "builder" ? "page" : undefined} onClick={() => navigate("builder")}><span className="tab-label"><Icon name="presentation" size={18} />Generátor</span>{route === "builder" && <Indicator group="main" />}</button>
      {isAdmin && <button aria-current={route === "admin" ? "page" : undefined} onClick={() => navigate("admin")}><span className="tab-label"><Icon name="library" size={18} />Knihovna obsahu</span>{route === "admin" && <Indicator group="main" />}</button>}
    </nav>}
    <div className="account">
      <Action icon="help" label="Nápověda a klávesové zkratky" onClick={() => setHelp(true)} />
      <span><Icon name="person" />{isAdmin ? "Administrátor" : "Obchodník"}</span>
      <Action icon="logout" label="Odhlásit se" onClick={handleLogout} />
    </div>
  </header>;
  return <>
    {role === null && <Login onLogin={setRole} />}
    {role !== null && role !== undefined && error && <div className="app">
      <a className="skip" href="#workspace">Přejít na obsah</a>
      {accountHeader}
      <main id="workspace" tabIndex={-1}>
        <div className="error-screen">
          <div className="blank" role="alert">
            <h1>Knihovnu se nepodařilo načíst</h1>
            <p>{error}</p>
            <button className="btn" onClick={() => setReload(x => x + 1)}>Zkusit znovu</button>
          </div>
        </div>
      </main>
    </div>}
    {ready && <div className="app">
      <a className="skip" href="#workspace">Přejít na obsah</a>
      {accountHeader}
      <main id="workspace" tabIndex={-1}>
        <CollapseAlert show={storageError}><p className="error" role="alert">Prohlížeč nedovolil uložit nastavení. Po zavření stránky se změny ztratí.</p></CollapseAlert>
        <div className="route-stage" data-dir={routeTransition?.dir ?? 0}>
          <MotionStill still={!!routeTransition}>
            <div className={"route" + builderClass} hidden={!showBuilder}>
              <Builder content={content!} setContent={setContent} cfg={cfg} setCfg={setCfg} notify={notify}
                active={route === "builder"} isAdmin={isAdmin} saved={!storageError} />
            </div>
            {showAdmin && <Admin className={adminClass} content={content!} setContent={setContent} notify={notify} onDirtyChange={setAdminDirty} />}
          </MotionStill>
        </div>
      </main>
      <Modal open={help} title="Nápověda" close={() => setHelp(false)}><Help /></Modal>
      <AnimatePresence mode="wait">
        {toast && <motion.div key={toast.msg} role={toast.err ? "alert" : "status"} className={"toast " + (toast.err ? "toast-error" : "toast-ok")}
          initial={reduced ? false : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }} transition={timing.enter}
          exit={{ opacity: 0, y: reduced ? 0 : 8, transition: reduced ? { duration: 0 } : timing.exit }}>
          <Icon name={toast.err ? "alert" : "check"} size={18} /><span>{toast.msg}</span>
        </motion.div>}
      </AnimatePresence>
    </div>}
    <AnimatePresence>
      {loading && <motion.div key="loading" className="app-loading" role="status" aria-live="polite"
        initial={false}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={reduced ? { duration: 0 } : timing.enter}>
        <span className="app-loading-inner"><span className="spinner" />Načítám…</span>
      </motion.div>}
    </AnimatePresence>
  </>;
}
