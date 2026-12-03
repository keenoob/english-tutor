import { useEffect, useRef, useState } from "react";
import { audioReview } from "../tutor";
import { isCancelled } from "../llm";
import { canPause, canSpeak, pauseSpeaking, resumeSpeaking, speakLines, stopSpeaking } from "../speech";
import type { AudioLine, ChatItem, SessionConfig, Settings } from "../types";

interface Props {
  settings: Settings;
  config: SessionConfig;
  items: ChatItem[];
  focus: string;
  lines: AudioLine[] | null;
  onLines: (lines: AudioLine[]) => void;
}

/** Explicação falada do relatório: em português, com os exemplos lidos em inglês. */
export default function AudioReview({ settings, config, items, focus, lines, onLines }: Props) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [paused, setPaused] = useState(false);
  const [current, setCurrent] = useState(-1);
  const ctl = useRef<AbortController | null>(null);
  const playId = useRef(0);
  const lineRefs = useRef<(HTMLLIElement | null)[]>([]);
  const voiceOk = canSpeak();

  useEffect(() => () => {
    ctl.current?.abort();
    stopSpeaking();
  }, []);

  useEffect(() => {
    if (current >= 0) lineRefs.current[current]?.scrollIntoView({ block: "nearest" });
  }, [current]);

  async function play(ls: AudioLine[]) {
    const id = ++playId.current;
    setReading(true);
    setPaused(false);
    setCurrent(-1);
    await speakLines(
      ls.map((l) => (l.lang === "en" ? { text: l.text, lang: "en-US" as const, rate: 0.9 } : { text: l.text, lang: "pt-BR" as const })),
      settings.speechRate,
      (i) => { if (id === playId.current) setCurrent(i); },
    );
    if (id !== playId.current) return; // outra leitura já começou
    setReading(false);
    setPaused(false);
    setCurrent(-1);
  }

  async function generate() {
    setLoading(true);
    setError(null);
    const c = new AbortController();
    ctl.current = c;
    try {
      const ls = await audioReview(settings, config, items, focus, c.signal);
      onLines(ls);
      setLoading(false);
      if (voiceOk) play(ls);
    } catch (e) {
      setLoading(false);
      if (!isCancelled(e)) setError(e instanceof Error ? e.message : String(e));
    }
  }

  function togglePause() {
    if (paused) resumeSpeaking();
    else pauseSpeaking();
    setPaused(!paused);
  }

  function stop() {
    playId.current++;
    stopSpeaking();
    setReading(false);
    setPaused(false);
    setCurrent(-1);
  }

  return (
    <div className="audio-box">
      <span className="audio-label">🎧 Explicação falada · em português</span>

      {!lines && !loading && (
        <>
          <p className="muted">
            O tutor explica em voz alta, em português, o que você errou e como poderia ter dito melhor, com os exemplos em
            inglês (cerca de 2 min).
          </p>
          {error && <div className="h-err">{error}</div>}
          <div className="row-btns">
            <button className="primary" onClick={generate}>{error ? "Tentar de novo" : voiceOk ? "▶ Ouvir explicação" : "Gerar explicação"}</button>
          </div>
        </>
      )}

      {loading && (
        <div className="muted">
          Preparando a explicação…{" "}
          <button className="link" onClick={() => ctl.current?.abort()}>Cancelar</button>
        </div>
      )}

      {lines && (
        <>
          <div className="row-btns">
            {reading ? (
              <>
                {canPause && <button className="primary" onClick={togglePause}>{paused ? "▶ Continuar" : "⏸ Pausar"}</button>}
                <button onClick={stop}>■ Parar</button>
              </>
            ) : (
              voiceOk && <button className="primary" onClick={() => play(lines)}>▶ Ouvir de novo</button>
            )}
          </div>
          <ol className="script">
            {lines.map((l, i) => (
              <li key={i} ref={(el) => { lineRefs.current[i] = el; }} className={`${l.lang} ${i === current ? "now" : ""}`}>
                {l.text}
              </li>
            ))}
          </ol>
        </>
      )}
    </div>
  );
}
