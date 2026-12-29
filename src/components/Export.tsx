"use client";

import { AnimatePresence, motion } from "motion/react";
import { createPortal } from "react-dom";
import { AlertBox, CollapseAlert, Disclosure, Indicator, motionEase, useReduced, useSwap } from "./Motion";
import { VideoProgress } from "./VideoProgress";
import type { Slide } from "./SlideView";
import { useEffect, useRef, useState } from "react";
import { downloadBlob, exportPptx, fetchVoices, generateVoiceSample, getVideo, startVideo, type Voice } from "../api";
import type { BuilderCfg, VideoJob } from "../types";
import { Icon } from "./Icon";
import { SwapText } from "./SwapText";
import { exportFilename, modulesLabel, pluralCs } from "../../shared/model.js";

type Props = {
  cfg: BuilderCfg; version: number; slides: Slide[]; issues: string[]; warnings: string[];
  changeVoice: (voice: string) => void; fix: (section: number, focusId?: string) => void;
  portalTarget?: HTMLElement | null;
};

const silent: Voice = { id: "none", label: "Bez komentáře", provider: "none" };

function formatTime(seconds: number) {
  const value = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  return `${Math.floor(value / 60)}:${String(value % 60).padStart(2, "0")}`;
}

function AudioSample({ src, active = true }: { src: string; active?: boolean }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  useEffect(() => {
    setPlaying(false);
    setTime(0);
    setDuration(0);
  }, [src]);
  useEffect(() => {
    if (active) return;
    const el = audio.current;
    if (!el) return;
    el.pause();
    setPlaying(false);
  }, [active]);
  useEffect(() => {
    const el = audio.current;
    if (!el) return;
    el.volume = volume;
    el.muted = muted;
  }, [volume, muted, src]);
  useEffect(() => {
    const el = audio.current;
    if (!el) return;
    const onTime = () => setTime(el.currentTime);
    const onDuration = () => setDuration(Number.isFinite(el.duration) ? el.duration : 0);
    const onEnded = () => { setPlaying(false); setTime(el.duration || 0); };
    el.addEventListener("timeupdate", onTime);
    el.addEventListener("loadedmetadata", onDuration);
    el.addEventListener("durationchange", onDuration);
    el.addEventListener("ended", onEnded);
    return () => {
      el.removeEventListener("timeupdate", onTime);
      el.removeEventListener("loadedmetadata", onDuration);
      el.removeEventListener("durationchange", onDuration);
      el.removeEventListener("ended", onEnded);
    };
  }, [src]);
  async function toggle() {
    const el = audio.current;
    if (!el) return;
    if (el.paused) {
      try { await el.play(); setPlaying(true); } catch { setPlaying(false); }
    } else {
      el.pause();
      setPlaying(false);
    }
  }
  const total = duration || 0;
  const percent = total > 0 ? Math.min(100, (time / total) * 100) : 0;
  const shownVolume = muted ? 0 : volume;
  return <div className="audio-player">
    <audio ref={audio} src={src} preload="metadata" />
    <button type="button" className="audio-play" aria-label={playing ? "Pozastavit ukázku" : "Přehrát ukázku"} onClick={toggle}>
      <Icon name={playing ? "pause" : "play"} size={18} />
    </button>
    <input className="audio-seek" type="range" min={0} max={total || 1} step={0.01}
      value={Math.min(time, total || 1)} aria-label="Pozice přehrávání"
      style={{ background: `linear-gradient(to right, var(--accent) ${percent}%, var(--track) ${percent}%)` }}
      onChange={e => {
        const next = Number(e.target.value);
        if (audio.current) audio.current.currentTime = next;
        setTime(next);
      }} />
    <span className="audio-time">{formatTime(time)} / {formatTime(total)}</span>
    <button type="button" className="audio-mute" aria-label={muted || volume === 0 ? "Zapnout zvuk" : "Ztlumit"} onClick={() => {
      if (muted || volume === 0) { setMuted(false); if (volume === 0) setVolume(1); }
      else setMuted(true);
    }}>
      <Icon name={muted || volume === 0 ? "mute" : "volume"} size={18} />
    </button>
    <input className="audio-volume" type="range" min={0} max={1} step={0.01} value={shownVolume} aria-label="Hlasitost"
      style={{ background: `linear-gradient(to right, var(--accent) ${shownVolume * 100}%, var(--track) ${shownVolume * 100}%)` }}
      onChange={e => { setMuted(false); setVolume(Number(e.target.value)); }} />
  </div>;
}

export function Export({ cfg, version, slides, issues, warnings, changeVoice, fix, portalTarget }: Props) {
  const reduced = useReduced();
  const [open, setOpen] = useState(false);
  const [video, setVideo] = useState(false);
  const panel = useSwap();
  const trigger = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const customerRef = useRef<HTMLSpanElement>(null);
  const summaryRestRef = useRef<HTMLSpanElement>(null);
  function close() {
    setOpen(false);
    requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true }));
  }
  function goTo(section: number, focusId?: string) {
    if (open) setOpen(false);
    fix(section, focusId);
  }
  useEffect(() => {
    if (portalTarget) portalTarget.dataset.open = String(open);
  }, [open, portalTarget]);

  const [job, setJob] = useState<VideoJob>();
  const count = slides.length;
  const [snapshot, setSnapshot] = useState<{ config: string; frames: Slide[]; started: number; customer: string }>();
  const [busy, setBusy] = useState<"download" | "sample" | "video" | "">("");
  const [error, setError] = useState("");
  const [complete, setComplete] = useState(false);
  const [voices, setVoices] = useState<Voice[]>([]);
  const [retry, setRetry] = useState(0);
  const [voiceError, setVoiceError] = useState("");
  const [sample, setSample] = useState("Dobrý den, představím vám personální a mzdový systém Vema.");
  const [sampleOpen, setSampleOpen] = useState(false);
  const [audio, setAudio] = useState("");
  const [connection, setConnection] = useState(false);
  const running = job?.status === "queued" || job?.status === "running";
  const available = cfg.voice === "none" || voices.some(v => v.id === cfg.voice);
  const config = JSON.stringify([cfg, version]);

  useEffect(() => {
    const customer = customerRef.current;
    const rest = summaryRestRef.current;
    if (!customer || !rest) return;
    let previous = customer.getBoundingClientRect().width;
    const observer = new ResizeObserver(() => {
      const next = customer.getBoundingClientRect().width;
      if (Math.abs(next - previous) < 0.5) return;
      if (reduced) { previous = next; return; }
      const transform = getComputedStyle(rest).transform;
      const current = transform && transform !== "none" ? new DOMMatrixReadOnly(transform).m41 : 0;
      const delta = current + previous - next;
      previous = next;
      rest.getAnimations().forEach(entry => entry.cancel());
      if (Math.abs(delta) > 0.5) {
        rest.animate(
          [{ transform: `translateX(${delta}px)` }, { transform: "none" }],
          { duration: 220, easing: "cubic-bezier(0.4, 0, 0.2, 1)" },
        );
      }
    });
    observer.observe(customer);
    return () => observer.disconnect();
  }, [reduced, video, running, snapshot, portalTarget]);

  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => panelRef.current?.focus({ preventScroll: true }));
    function onKey(e: KeyboardEvent) {
      if (e.key !== "Escape" || e.defaultPrevented || document.querySelector("dialog[open]")) return;
      if ((e.target as HTMLElement).closest("select")) return;
      e.preventDefault();
      close();
    }
    window.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  useEffect(() => {
    if (!video || running) return;
    let active = true;
    setVoiceError("");
    fetchVoices().then(list => { if (active) setVoices(list); })
      .catch(() => { if (active) setVoiceError("Hlasy nelze načíst. Můžete vytvořit tiché video."); });
    return () => { active = false; };
  }, [video, retry, running]);

  useEffect(() => () => { if (audio) URL.revokeObjectURL(audio); }, [audio]);

  useEffect(() => {
    if (!running || !job) return;
    let stopped = false;
    let timer: number;
    async function poll(id: string) {
      try {
        const updated = await getVideo(id);
        if (!stopped) { setConnection(false); setJob(updated); }
      } catch {
        if (!stopped) {
          setConnection(true);
          timer = window.setTimeout(() => poll(id), 3500);
        }
      }
    }
    timer = window.setTimeout(() => poll(job.id), 1000);
    return () => { stopped = true; window.clearTimeout(timer); };
  }, [job, running]);

  async function run(action: "sample" | "download" | "video") {
    setError("");
    setBusy(action);
    setComplete(false);
    try {
      if (action === "download") {
        const file = await exportPptx(cfg);
        downloadBlob(file, exportFilename(cfg.customer));
        setComplete(true);
      } else if (action === "sample") {
        setAudio(URL.createObjectURL(await generateVoiceSample(cfg.voice, sample)));
      } else {
        const { id } = await startVideo(cfg, cfg.voice);
        setConnection(false);
        setSnapshot({ config, frames: slides, started: Date.now(), customer: cfg.customer });
        setJob({ id, status: "queued", progress: 0, step: "Připravuji video…", log: [] });
      }
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(""); }
  }

  const visibleWarnings = warnings.filter(w => !issues.includes(w));
  return <>
    <button ref={trigger} type="button" className="btn primary export-toggle" aria-expanded={open} aria-controls="export-panel"
      onClick={() => {
        if (open) { close(); return; }
        if (job) setVideo(true);
        setOpen(true);
        setError("");
        setComplete(false);
      }}>
      <SwapText textKey={open ? "close" : running ? "running" : job?.status || "idle"} resize>
        {open ? <><Icon name="close" size={18} />Zavřít export</> :
          running ? <><span className="spinner" /><span className="count">Video {Math.floor(job.progress)} %</span></> :
          <><Icon name="download" size={18} />{job?.status === "done" ? "Video ke stažení" : job?.status === "error" ? "Chyba videa" : "Exportovat"}</>}
      </SwapText>
    </button>
    {portalTarget && createPortal(
      <aside ref={panelRef} className="export-panel" id="export-panel" tabIndex={-1} aria-labelledby="export-panel-title">
        <div className="export-panel-head">
          <div className="line">
            <h2 id="export-panel-title">Export prezentace</h2>
            <button type="button" className="action export-close" aria-label="Zavřít export" title="Zavřít export" onClick={close}>
              <Icon name="close" size={20} />
            </button>
          </div>
          <p>
            {video && running && snapshot
              ? <SwapText textKey={`${snapshot.customer || "Nabídka"}:${snapshot.frames.length}`}>
                  {snapshot.customer || "Nabídka"}, {snapshot.frames.length} {pluralCs(snapshot.frames.length, "snímek", "snímky", "snímků")}
                </SwapText>
              : <>
                  <span className="summary-customer" ref={customerRef}>
                    <SwapText textKey={cfg.customer.trim() ? "named" : "placeholder"}>
                      {cfg.customer || "Bez názvu zákazníka"}
                    </SwapText>
                  </span>
                  <span className="summary-rest" ref={summaryRestRef}>,{" "}
                    <SwapText textKey={`${cfg.topicIds.length}:${count}`} resize>
                      {`${modulesLabel(cfg.topicIds.length)}, ${count} ${pluralCs(count, "snímek", "snímky", "snímků")}`}
                    </SwapText>
                  </span>
                </>}
          </p>
          <div className="segmented">
            <button type="button" aria-pressed={!video} onClick={() => { setVideo(false); setError(""); }}><Icon name="presentation" />PowerPoint{!video && <Indicator group="format" />}</button>
            <button type="button" aria-pressed={video} onClick={() => { setVideo(true); setError(""); }}><Icon name="video" />Video MP4{video && <Indicator group="format" />}</button>
          </div>
        </div>
        <div className="export-panel-body">
          <div className="export-common stack">
            <AnimatePresence initial={false}>
              {issues.map(issue => issue.startsWith("Odkaz na kalkulaci")
                ? <AlertBox key={issue}>
                    <button type="button" className="error error-action-card" onClick={() => goTo(2, "excel-url")}>
                      <span className="error-text">{issue}</span>
                      <span className="error-cta">Upravit<Icon name="arrow-right" size={16} /></span>
                    </button>
                  </AlertBox>
                : <AlertBox key={issue}><p role="alert" className="error">{issue}</p></AlertBox>)}
            </AnimatePresence>
            <AnimatePresence initial={false}>
              {visibleWarnings.map((w, wi) => {
                const last = wi === visibleWarnings.length - 1;
                const action = w === "Chybí název zákazníka."
                  ? { label: "Doplnit", section: 0, focusId: "customer-name" }
                  : w === "Nejsou vybrány žádné moduly."
                    ? { label: "Vybrat", section: 1, focusId: "module-search" }
                    : null;
                return (
                  <motion.div key={w} className="warning-collapse"
                    initial={reduced ? false : { height: 0, opacity: 0, marginBottom: 0 }}
                    animate={{ height: "auto", opacity: 1, marginBottom: last ? 20 : 10 }}
                    exit={reduced ? { opacity: 0, height: 0, marginBottom: 0, transition: { duration: 0 } }
                      : { height: 0, opacity: 0, marginBottom: 0 }}
                    transition={reduced ? { duration: 0 } : {
                      height: { duration: 0.32, ease: motionEase },
                      marginBottom: { duration: 0.32, ease: motionEase },
                      opacity: { duration: 0.18, ease: motionEase },
                    }}>
                    {action ? (
                      <button type="button" className="notice notice-action-card"
                        onClick={() => goTo(action.section, action.focusId)}>
                        <span className="notice-icon" aria-hidden="true"><Icon name="alert" size={18} /></span>
                        <span className="notice-text">{w}</span>
                        <span className="notice-cta">{action.label}<Icon name="arrow-right" size={16} /></span>
                      </button>
                    ) : (
                      <p className="notice">
                        <span className="notice-icon" aria-hidden="true"><Icon name="alert" size={18} /></span>
                        <span className="notice-text">{w}</span>
                      </p>
                    )}
                  </motion.div>
                );
              })}
            </AnimatePresence>
            <CollapseAlert show={!!error}><p role="alert" className="error">{error}</p></CollapseAlert>
          </div>
          <div className="export-divider" aria-hidden="true" />
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={String(video)} className="stack export-format" {...panel}>
              {video && job && snapshot && <>
                {snapshot.config !== config && <div className="export-shared-block"><p className="notice"><span className="notice-icon" aria-hidden="true"><Icon name="alert" size={18} /></span><span>Video odpovídá dřívější verzi nabídky pro {snapshot.customer || "zákazníka"}.</span></p></div>}
                <CollapseAlert show={job.status === "error"}><p className="error" role="alert">{job.error}</p></CollapseAlert>
                {job.status !== "error" && <VideoProgress job={job} frames={snapshot.frames} started={snapshot.started} connection={connection} />}
              </>}
              {!(video && running) && (video ? <>
                <label>Hlas komentáře<select value={cfg.voice} disabled={!!busy}
                  onChange={e => { changeVoice(e.target.value); setAudio(""); setError(""); }}>
                  {!available && <option value={cfg.voice} disabled>{!voices.length && !voiceError ? "Načítám hlasy…" : "Zvolený hlas není dostupný"}</option>}
                  {[...voices, silent].map(v => <option key={v.id} value={v.id}>{v.label}</option>)}
                </select></label>
                <CollapseAlert show={!!voiceError}><p className="error" role="alert">{voiceError} <button type="button" className="text-button" onClick={() => setRetry(retry + 1)}>Načíst znovu</button></p></CollapseAlert>
                {cfg.voice !== "none" && <>
                  <p className="muted">Text ukázky nebo komentářů včetně názvu zákazníka obdrží vybraná hlasová služba.</p>
                  <button type="button" className="disclosure-toggle" aria-expanded={sampleOpen} onClick={() => setSampleOpen(v => !v)}>
                    Vyzkoušet hlas<Icon name="chevron-down" />
                  </button>
                  <Disclosure open={sampleOpen}>
                    <div className="stack inset">
                      <label>Text ukázky (max. 500 znaků)<textarea rows={3} value={sample} maxLength={500}
                        onChange={e => { setSample(e.target.value); setAudio(""); }} disabled={!!busy} /></label>
                      <button type="button" className="btn" disabled={!!busy || !available || !sample.trim()} onClick={() => run("sample")}>
                        <SwapText textKey={busy === "sample" ? "busy" : "idle"} resize>
                          {busy === "sample" ? <><span className="spinner" />Připravuji ukázku…</> : <><Icon name="play" />Vytvořit ukázku</>}
                        </SwapText>
                      </button>
                      {audio && <AudioSample src={audio} active={open} />}
                    </div>
                  </Disclosure>
                </>}
                {!running && <button type="button" className={job?.status === "done" ? "btn" : "btn primary"} disabled={!!busy || !available || !cfg.topicIds.length || !!issues.length}
                  onClick={() => run("video")}>
                  <SwapText textKey={busy === "video" ? "busy" : job ? "again" : "create"} resize>
                    {busy === "video" ? <><span className="spinner" />Spouštím…</> : <><Icon name="video" />{job ? "Vytvořit nové video" : "Vytvořit video"}</>}
                  </SwapText>
                </button>}
              </> : <>
                <p className="muted">Upravitelný soubor PPTX ve formátu 16:9. Text komentáře bude v poznámkách řečníka.</p>
                <button type="button" className="btn primary" disabled={!!busy || !cfg.topicIds.length || !!issues.length} onClick={() => run("download")}>
                  <SwapText textKey={busy === "download" ? "busy" : "idle"} resize>
                    {busy === "download" ? <><span className="spinner" />Připravuji soubor…</> : <><Icon name="download" />Stáhnout PowerPoint</>}
                  </SwapText>
                </button>
                {complete && <p role="status">Soubor je připravený ke stažení v prohlížeči.</p>}
              </>)}
            </motion.div>
          </AnimatePresence>
        </div>
      </aside>,
      portalTarget
    )}
  </>;
}
