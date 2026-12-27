"use client";

import { AnimatePresence, motion, useIsPresent } from "motion/react";
import { timing, useReduced } from "./Motion";
import { createContext, useCallback, useContext, useId, useRef, useLayoutEffect, useState, type ReactNode, type ButtonHTMLAttributes } from "react";
import { Icon, type IconName } from "./Icon";

export type Notify = (message: string, error?: boolean) => void;

export function Action({ icon, label, ...props }: { icon: IconName; label: string } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" className="action" aria-label={label} title={label} {...props}><Icon name={icon} size={19} /></button>;
}

export function PresenceAction({ show, icon, label, onClick }: { show: boolean; icon: IconName; label: string; onClick?: () => void }) {
  const reduced = useReduced();
  return <AnimatePresence initial={false}>
    {show && <motion.button type="button" className="action" aria-label={label} title={label}
      initial={reduced ? false : { opacity: 0, scale: 0.8 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.8, transition: reduced ? { duration: 0 } : timing.exit }}
      transition={timing.pop} onClick={onClick}><Icon name={icon} size={19} /></motion.button>}
  </AnimatePresence>;
}

export function Search({ label, value, onChange }: { label: string; value: string; onChange: (q: string) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  return <div className="search">
    <Icon name="search" size={18} />
    <input ref={ref} aria-label={label} placeholder={label} value={value}
      onChange={e => onChange(e.target.value)} onKeyDown={e => { if (e.key === "Escape" && value) { e.preventDefault(); onChange(""); } }} />
    <PresenceAction show={!!value} icon="close" label="Zrušit hledání" onClick={() => { onChange(""); ref.current?.focus(); }} />
  </div>;
}

type DialogProps = {
  title: string; children: ReactNode; close: () => void; large?: boolean;
};

export function Modal({ open, onExited, ...props }: DialogProps & { open: boolean; onExited?: () => void }) {
  return <AnimatePresence onExitComplete={onExited}>
    {open && <Dialog key="dialog" {...props} />}
  </AnimatePresence>;
}

function Dialog({ title, children, close, large }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const present = useIsPresent();
  const reduced = useReduced();
  const id = useId();
  useLayoutEffect(() => {
    const dialog = ref.current!;
    const before = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      if (before instanceof HTMLElement) before.focus({ preventScroll: true });
    };
  }, []);
  return <motion.dialog ref={ref} aria-modal="true" data-leaving={!present || undefined}
    layout={large || reduced ? false : "position"}
    initial={reduced ? false : { opacity: 0, scale: large ? 0.985 : 0.96, y: large ? 0 : 12 }}
    animate={{ opacity: 1, scale: 1, y: 0 }} transition={timing.dialog.enter}
    exit={{ opacity: 0, scale: reduced || large ? 1 : 0.98, y: reduced || large ? 0 : 6,
      transition: reduced ? { duration: 0 } : timing.dialog.exit }}
    className={large ? "cinema" : "modal"} aria-labelledby={id}
    onCancel={e => { e.preventDefault(); if (present) close(); }}
    onClick={e => { if (present && e.target === e.currentTarget) close(); }}>
    <div className="dialog-content" inert={!present}>
      <div className="line"><h2 id={id}>{title}</h2><Action icon="close" label="Zavřít" onClick={close} /></div>
      {children}
    </div>
  </motion.dialog>;
}

export type ConfirmOptions = {
  title: string; message: string; confirmLabel?: string; cancelLabel?: string; danger?: boolean;
};

const ConfirmContext = createContext<(options: ConfirmOptions) => Promise<boolean>>(() => Promise.resolve(false));
export const useConfirm = () => useContext(ConfirmContext);

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<(ConfirmOptions & { resolve: (value: boolean) => void }) | null>(null);
  const [open, setOpen] = useState(false);
  const ask = useCallback((options: ConfirmOptions) => new Promise<boolean>(resolve => {
    setRequest({ ...options, resolve });
    setOpen(true);
  }), []);
  function answer(value: boolean) {
    if (!request) return;
    setOpen(false);
    request.resolve(value);
  }
  return <ConfirmContext.Provider value={ask}>
    {children}
    <Modal open={open} title={request?.title || ""} close={() => answer(false)} onExited={() => setRequest(null)}>
      {request && <div className="confirm-dialog">
        <div className="confirm-message">
          <span className={request.danger ? "confirm-icon danger" : "confirm-icon"} aria-hidden="true"><Icon name="alert" size={20} /></span>
          <p>{request.message}</p>
        </div>
        <div className="confirm-actions">
          <button type="button" className="btn" autoFocus onClick={() => answer(false)}>{request.cancelLabel || "Zrušit"}</button>
          <button type="button" className={request.danger ? "btn btn-danger" : "btn primary"} onClick={() => answer(true)}>
            {request.confirmLabel || "Potvrdit"}
          </button>
        </div>
      </div>}
    </Modal>
  </ConfirmContext.Provider>;
}

export function Check({ checked, disabled, indeterminate, onChange }: {
  checked: boolean; disabled?: boolean; indeterminate?: boolean; onChange: (value: boolean) => void;
}) {
  const state = indeterminate ? "indeterminate" : checked ? "checked" : "unchecked";
  return <span className="checkbox" data-state={state}>
    <input type="checkbox" checked={checked} disabled={disabled}
      aria-checked={indeterminate ? "mixed" : undefined}
      ref={el => { if (el) el.indeterminate = !!indeterminate; }}
      onChange={e => onChange(e.target.checked)} />
    <span className="checkbox-box" aria-hidden="true">
      <svg viewBox="0 0 18 18" focusable="false">
        <path className="checkbox-tick" d="M4.1 9.4 7.35 12.45 13.9 5.75" pathLength="1" />
        <path className="checkbox-dash" d="M4.5 9 H13.5" pathLength="1" />
      </svg>
    </span>
  </span>;
}

export function Switch({ label, checked, onChange }: { label: string; checked: boolean; onChange: (value: boolean) => void }) {
  return <label className="switch"><span>{label}</span><input type="checkbox" role="switch" checked={checked} onChange={e => onChange(e.target.checked)} /></label>;
}

export const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

export function move<T>(items: T[], index: number, to: number) {
  const copy = items.slice();
  const [item] = copy.splice(index, 1);
  copy.splice(to, 0, item);
  return copy;
}
