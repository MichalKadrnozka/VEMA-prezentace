import { VideoProgress } from "./VideoProgress";
import type { Slide } from "./SlideView";
import { useEffect, useState } from "react";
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

export function Export({ cfg, version, slides, issues, warnings, changeVoice, fix }: Props) {
  const [open, setOpen] = useState(false);
  const [video, setVideo] = useState(false);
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
    {open && <Modal title="Export prezentace" close={() => setOpen(false)}>
      <div className="stack">
        {video && running && snapshot ? <p>{snapshot.customer || "Nabídka"} · {snapshot.frames.length} {pluralCs(snapshot.frames.length, "snímek", "snímky", "snímků")}</p> :
          <p>{cfg.customer || "Bez názvu zákazníka"} · {modulesLabel(cfg.topicIds.length)} · {count} {pluralCs(count, "snímek", "snímky", "snímků")}</p>}
        <div className="segmented">
          <button aria-pressed={!video} onClick={() => { setVideo(false); setError(""); }}><Icon name="presentation" />PowerPoint</button>
          <button aria-pressed={video} onClick={() => { setVideo(true); setError(""); }}><Icon name="video" />Video MP4</button>
        </div>
        {video && job && snapshot && <>
          {snapshot.config !== config && <p className="notice">Video odpovídá dřívější verzi nabídky pro {snapshot.customer || "zákazníka"}.</p>}
          {job.status === "error" ? <p className="error" role="alert">{job.error}</p> :
            <VideoProgress job={job} frames={snapshot.frames} started={snapshot.started} connection={connection} />}
        </>}
        {!(video && running) && <>
        <div className="line">
          <strong>{cfg.validUntil ? "Platnost nabídky do " + formatDateCs(cfg.validUntil) : "Platnost není zadaná"}</strong>
          <button className="text-button" onClick={() => { setOpen(false); fix(0); }}>{cfg.validUntil ? "Upravit" : "Doplnit platnost"}</button>
        </div>
        {issues.map(issue => <p role="alert" key={issue} className="error">{issue}</p>)}
        {warnings.filter(w => !issues.includes(w)).map(w => <p className="notice" key={w}>{w}</p>)}
        {!cfg.topicIds.length && <button className="btn primary" onClick={() => { setOpen(false); fix(1); }}>Vybrat moduly<Icon name="arrow-right" /></button>}
        {!video ? <>
          <p className="muted">Upravitelný soubor PPTX ve formátu 16:9. Text komentáře bude v poznámkách řečníka.</p>
          <button className="btn primary" disabled={!!busy || !cfg.topicIds.length || !!issues.length} onClick={() => run("download")}>
            <Icon name="download" />{busy === "download" ? "Připravuji soubor…" : "Stáhnout PowerPoint"}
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
            <details><summary>Vyzkoušet hlas</summary>
              <div className="stack inset">
                <label>Text ukázky (max. 500 znaků)<textarea rows={3} value={sample} maxLength={500}
                  onChange={e => { setSample(e.target.value); setAudio(""); }} disabled={!!busy} /></label>
                <button className="btn" disabled={!!busy || !available || !sample.trim()} onClick={() => run("sample")}>
                  <Icon name="play" />{busy === "sample" ? "Připravuji ukázku…" : "Vytvořit ukázku"}
                </button>
                {audio && <audio src={audio} controls aria-label="Hlasová ukázka" />}
              </div>
            </details>
          </>}
          {!running && <button className={job?.status === "done" ? "btn" : "btn primary"} disabled={!!busy || !available || !cfg.topicIds.length || !!issues.length}
            onClick={() => run("video")}><Icon name="video" />{busy === "video" ? "Spouštím…" : job ? "Vytvořit nové video" : "Vytvořit video"}</button>}
        </>}
        </>}
        {error && <p role="alert" className="error">{error}</p>}
      </div>
    </Modal>}
  </>;
}
