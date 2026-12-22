import { useId, useRef, useEffect, type ReactNode, type ButtonHTMLAttributes } from "react";
import { Icon, type IconName } from "./Icon";

export type Notify = (message: string, error?: boolean) => void;

export function Action({ icon, label, ...props }: { icon: IconName; label: string } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" className="action" aria-label={label} title={label} {...props}><Icon name={icon} size={19} /></button>;
}

export function Search({ label, value, onChange }: { label: string; value: string; onChange: (q: string) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  return <div className="search">
    <Icon name="search" size={18} />
    <input ref={ref} aria-label={label} placeholder={label} value={value}
      onChange={e => onChange(e.target.value)} onKeyDown={e => { if (e.key === "Escape" && value) { e.preventDefault(); onChange(""); } }} />
    {value && <Action icon="close" label="Zrušit hledání" onClick={() => { onChange(""); ref.current?.focus(); }} />}
  </div>;
}

export function Modal({ title, children, close, large = false }: {
  title: string; children: ReactNode; close: () => void; large?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current!;
    const before = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      if (before instanceof HTMLElement) before.focus({ preventScroll: true });
    };
  }, []);
  return <dialog ref={ref} className={large ? "cinema" : "modal"} aria-labelledby={id}
    onCancel={e => { e.preventDefault(); close(); }}
    onClick={e => { if (e.target === e.currentTarget) close(); }}>
    <div className="dialog-content">
      <div className="line"><h2 id={id}>{title}</h2><Action icon="close" label="Zavřít" onClick={close} /></div>
      {children}
    </div>
  </dialog>;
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
