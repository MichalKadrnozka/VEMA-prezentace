import { useEffect, useState } from "react";
import type { VideoJob } from "../types";
import { Icon } from "./Icon";
import { SlideView, type Slide } from "./SlideView";
import { SwapText } from "./SwapText";

const phases = [
  ["prepare", "Příprava prezentace"],
  ["convert", "Převod snímků"],
  ["render", "Vytvoření videa"],
  ["merge", "Spojení do MP4"],
  ["done", "Video je hotové"],
];

function time(seconds: number) {
  const s = Math.max(0, Math.round(seconds));
  return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
}

export function VideoProgress({ job, frames, started, connection }: {
  job: VideoJob; frames: Slide[]; started: number; connection: boolean;
}) {
  const [elapsed, setElapsed] = useState(() => Date.now() - started);
  const done = job.status === "done";
  useEffect(() => {
    if (done) return;
    const timer = window.setInterval(() => setElapsed(Date.now() - started), 1000);
    return () => window.clearInterval(timer);
  }, [started, done]);

  if (done) {
    const info = [job.duration && time(job.duration), "Full HD", job.size && (job.size / 1048576).toLocaleString("cs-CZ", { maximumFractionDigits: 1 }) + " MB"].filter(Boolean).join(", ");
    return <div className="video-done">
      <Icon name="check" size={24} />
      <div role="status"><h3>Video je hotové</h3>
        <p className="muted"><SwapText className="swap-wrap" textKey={info}>{info}</SwapText></p>
      </div>
      {job.url && <a className="btn primary" href={job.url}><Icon name="download" />Stáhnout MP4</a>}
    </div>;
  }

  const current = Math.max(0, phases.findIndex(([id]) => id === job.phase));
  const frame = job.phase === "render" && job.current && job.count === frames.length ? frames[job.current - 1] : null;
  const percent = Math.floor(job.progress);
  const renderCount = `${job.completed} / ${job.count} hotovo`;
  const frameTitle = `Snímek ${job.current} – ${job.title}`;
  const stepLabel = connection ? "Obnovuji připojení k serveru…" : job.step;
  return <section className="video-progress" aria-label="Vytváření videa">
    <div className="line"><strong>{percent} %</strong><span>Uplynulo {time(elapsed / 1000)}</span></div>
    <div className="progress-track" role="progressbar" aria-valuenow={percent} aria-label="Celkový postup">
      <div style={{ transform: `scaleX(${job.progress / 100})` }} />
    </div>
    <ol>
      {phases.slice(0, 4).map(([id, label], i) => <li key={id} className={i < current ? "complete" : i === current ? "now" : ""}
        aria-current={i === current ? "step" : undefined}>
        <span className="phase-icon" aria-hidden="true">{i < current ? <Icon name="check" /> : i === current ? <span className="spinner" /> : i + 1}</span>
        <div>
          <div className="line">{label}
            {id === "render" && job.current && <span><SwapText textKey={renderCount} resize>{renderCount}</SwapText></span>}
          </div>
          {i === current && <div className="current-frame" role="status" aria-atomic="true">
            {frame && <div key={job.current} aria-hidden="true"><SlideView slide={frame} /></div>}
            <div>
              {job.phase === "render" && <strong><SwapText className="swap-wrap" textKey={frameTitle}>{frameTitle}</SwapText></strong>}
              <p><SwapText className="swap-wrap" textKey={stepLabel}>{stepLabel}</SwapText></p>
            </div>
          </div>}
        </div>
      </li>)}
    </ol>
    <p className="muted">Okno můžete zavřít a dál pracovat. Stav videa uvidíte v záhlaví. Nechte tuto stránku otevřenou.</p>
  </section>;
}
