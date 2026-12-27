"use client";

import { AnimatePresence, motion } from "motion/react";
import { Disclosure, Indicator, useReduced, useSwap } from "./Motion";
import { VideoProgress } from "./VideoProgress";
import type { Slide } from "./SlideView";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { downloadBlob, exportPptx, fetchVoices, generateVoiceSample, getVideo, startVideo, type Voice } from "../api";
import type { BuilderCfg, VideoJob } from "../types";
import { fold, Modal } from "./Controls";
import { Icon } from "./Icon";
import { formatDateCs, modulesLabel, pluralCs } from "../../shared/model.js";

type Props = {
  cfg: BuilderCfg; version: number; slides: Slide[]; issues: string[]; warnings: string[];
  changeVoice: (voice: string) => void; fix: (section: number) => void;
};

const silent: Voice = { id: "none", label: "Bez komentáře", provider: "none" };

function Grow({ children }: { children: ReactNode }) {
  const reduced = useReduced();
  const box = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const last = useRef<number | null>(null);
  useEffect(() => {
    const outer = box.current;
    const content = inner.current;
    if (!outer || !content) return;
    const apply = (height: number) => {
      const previous = last.current;
      last.current = height;
      if (previous == null || reduced || Math.abs(previous - height) < 0.5) {
        outer.style.height = `${height}px`;
        return;
      }
      const current = outer.offsetHeight;
      if (Math.abs(height - current) <= 70) {
        outer.style.height = `${height}px`;
        return;
      }
      outer.getAnimations().forEach(animation => animation.cancel());
      outer.style.height = `${height}px`;
      const animation = outer.animate(
        [{ height: `${current}px` }, { height: `${height}px` }],
        { duration: 260, easing: "cubic-bezier(0.4, 0, 0.2, 1)" },
      );
      animation.onfinish = () => { outer.style.height = `${height}px`; };
    };
    apply(content.offsetHeight);
    const observer = new ResizeObserver(() => apply(content.offsetHeight));
    observer.observe(content);
    return () => {
      observer.disconnect();
      outer.getAnimations().forEach(animation => animation.cancel());
    };
  }, [reduced]);
  return <div className="dialog-grow" ref={box}><div ref={inner}>{children}</div></div>;
}

function formatTime(seconds: number) {
  const value = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  return `${Math.floor(value / 60)}:${String(value % 60).padStart(2, "0")}`;
}

function AudioSample({ src }: { src: string }) {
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
      <Icon name={playing ? "pause" : "play"} size={17} />
    </button>
    <input className="audio-seek" type="range" min={0} max={total || 1} step={0.01}
      value={Math.min(time, total || 1)} aria-label="Pozice přehrávání"
      style={{ background: `linear-gradient(to right, var(--accent) ${percent}%, #d6dfe9 ${percent}%)` }}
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
      <Icon name={muted || volume === 0 ? "mute" : "volume"} size={17} />
    </button>
    <input className="audio-volume" type="range" min={0} max={1} step={0.01} value={shownVolume} aria-label="Hlasitost"
      style={{ background: `linear-gradient(to right, var(--accent) ${shownVolume * 100}%, #d6dfe9 ${shownVolume * 100}%)` }}
      onChange={e => { setMuted(false); setVolume(Number(e.target.value)); }} />
  </div>;
}

export function Export({ cfg, version, slides, issues, warnings, changeVoice, fix }: Props) {
  const [open, setOpen] = useState(false);
  const [video, setVideo] = useState(false);
  const panel = useSwap();
  const destination = useRef<number | undefined>(undefined);
  function goTo(section: number) {
    destination.current = section;
    setOpen(false);
  }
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
    if (!video || !open || running) return;
    let active = true;
    setVoiceError("");
    fetchVoices().then(list => { if (active) setVoices(list); })
      .catch(() => { if (active) setVoiceError("Hlasy nelze načíst. Můžete vytvořit tiché video."); });
    return () => { active = false; };
  }, [open, video, retry, running]);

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
        const name = fold(cfg.customer).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
        downloadBlob(file, `Vema-${name || "nabidka"}.pptx`);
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

  return <>
    <button className="btn primary" onClick={() => { if (job) setVideo(true); setOpen(true); setError(""); setComplete(false); }}>
      {running ? <><span className="spinner" />Video {Math.floor(job.progress)} %</> :
        <><Icon name="download" size={18} />{job?.status === "done" ? "Video ke stažení" : job?.status === "error" ? "Chyba videa" : "Exportovat"}</>}
    </button>
    <Modal open={open} title="Export prezentace" close={() => setOpen(false)} onExited={() => {
      if (destination.current !== undefined) fix(destination.current);
      destination.current = undefined;
    }}>
      <Grow>
      <div className="stack">
        {video && running && snapshot ? <p>{snapshot.customer || "Nabídka"} · {snapshot.frames.length} {pluralCs(snapshot.frames.length, "snímek", "snímky", "snímků")}</p> :
          <p>{cfg.customer || "Bez názvu zákazníka"} · {modulesLabel(cfg.topicIds.length)} · {count} {pluralCs(count, "snímek", "snímky", "snímků")}</p>}
        <div className="segmented">
          <button aria-pressed={!video} onClick={() => { setVideo(false); setError(""); }}><Icon name="presentation" />PowerPoint{!video && <Indicator group="format" />}</button>
          <button aria-pressed={video} onClick={() => { setVideo(true); setError(""); }}><Icon name="video" />Video MP4{video && <Indicator group="format" />}</button>
        </div>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={String(video)} className="stack" {...panel}>
            {video && job && snapshot && <>
            {snapshot.config !== config && <p className="notice"><span className="notice-icon" aria-hidden="true"><Icon name="alert" size={18} /></span><span>Video odpovídá dřívější verzi nabídky pro {snapshot.customer || "zákazníka"}.</span></p>}
            {job.status === "error" ? <p className="error" role="alert">{job.error}</p> :
              <VideoProgress job={job} frames={snapshot.frames} started={snapshot.started} connection={connection} />}
          </>}
          {!(video && running) && <>
            <div className="line">
              <strong>{cfg.validUntil ? "Platnost nabídky do " + formatDateCs(cfg.validUntil) : "Platnost není zadaná"}</strong>
              <button className="text-button" onClick={() => goTo(0)}>{cfg.validUntil ? "Upravit" : "Doplnit platnost"}</button>
            </div>
            {issues.map(issue => <p role="alert" key={issue} className="error">{issue}</p>)}
            {warnings.filter(w => !issues.includes(w)).map(w => <p className="notice" key={w}><span className="notice-icon" aria-hidden="true"><Icon name="alert" size={18} /></span><span>{w}</span></p>)}
            {!cfg.topicIds.length && <button className="btn primary" onClick={() => goTo(1)}>Vybrat moduly<Icon name="arrow-right" /></button>}
            {!video ? <>
              <p className="muted">Upravitelný soubor PPTX ve formátu 16:9. Text komentáře bude v poznámkách řečníka.</p>
              <button className="btn primary" disabled={!!busy || !cfg.topicIds.length || !!issues.length} onClick={() => run("download")}>
                {busy === "download" ? <><span className="spinner" />Připravuji soubor…</> : <><Icon name="download" />Stáhnout PowerPoint</>}
              </button>
              {complete && <p role="status">Soubor je připravený ke stažení v prohlížeči.</p>}
            </> : <>
              <label>Hlas komentáře<select value={cfg.voice} disabled={!!busy}
                onChange={e => { changeVoice(e.target.value); setAudio(""); setError(""); }}>
                {!available && <option value={cfg.voice} disabled>{!voices.length && !voiceError ? "Načítám hlasy…" : "Zvolený hlas není dostupný"}</option>}
                {[...voices, silent].map(v => <option key={v.id} value={v.id}>{v.label}</option>)}
              </select></label>
              {voiceError && <p className="error" role="alert">{voiceError} <button className="text-button" onClick={() => setRetry(retry + 1)}>Načíst znovu</button></p>}
              {cfg.voice !== "none" && <>
                <p className="muted">Text ukázky nebo komentářů včetně názvu zákazníka obdrží vybraná hlasová služba.</p>
                <button type="button" className="disclosure-toggle" aria-expanded={sampleOpen} onClick={() => setSampleOpen(v => !v)}>
                  Vyzkoušet hlas<Icon name="chevron-down" />
                </button>
                <Disclosure open={sampleOpen}>
                  <div className="stack inset">
                    <label>Text ukázky (max. 500 znaků)<textarea rows={3} value={sample} maxLength={500}
                      onChange={e => { setSample(e.target.value); setAudio(""); }} disabled={!!busy} /></label>
                    <button className="btn" disabled={!!busy || !available || !sample.trim()} onClick={() => run("sample")}>
                      {busy === "sample" ? <><span className="spinner" />Připravuji ukázku…</> : <><Icon name="play" />Vytvořit ukázku</>}
                    </button>
                    {audio && <AudioSample src={audio} />}
                  </div>
                </Disclosure>
              </>}
              {!running && <button className={job?.status === "done" ? "btn" : "btn primary"} disabled={!!busy || !available || !cfg.topicIds.length || !!issues.length}
                onClick={() => run("video")}>
                {busy === "video" ? <><span className="spinner" />Spouštím…</> : <><Icon name="video" />{job ? "Vytvořit nové video" : "Vytvořit video"}</>}
              </button>}
            </>}
          </>}
            {error && <p role="alert" className="error">{error}</p>}
          </motion.div>
        </AnimatePresence>
      </div>
      </Grow>
    </Modal>
  </>;
}
