import { useEffect, useRef, useState } from "react";
import { askHelper } from "../tutor";
import { isCancelled } from "../llm";
import { speechInputSupported, startRecording, type Recorder } from "../speech";
import type { HelperAnswer, SessionConfig, Settings } from "../types";

interface Props {
  settings: Settings;
  config: SessionConfig;
  lastTutorLine: string;
  draft: string;
  onUse: (text: string) => void;
  onSpeak: (text: string) => void;
  onClose: () => void;
}

interface Entry {
  id: number;
  q: string;
  status: "loading" | "done" | "error";
  answer?: HelperAnswer;
  error?: string;
}

/** Ajuda em português: chamada separada, não entra no histórico nem na nota da conversa. */
export default function HelperPanel({ settings, config, lastTutorLine, draft, onUse, onSpeak, onClose }: Props) {
  const [log, setLog] = useState<Entry[]>([]);
  const [question, setQuestion] = useState("");
  const [recording, setRecording] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const busy = log.some((e) => e.status === "loading");
  const recRef = useRef<Recorder | null>(null);
  const ctlRef = useRef<AbortController | null>(null);
  const questionRef = useRef("");
  const stoppedByUser = useRef(false);
  const logRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const logStateRef = useRef<Entry[]>(log);
  const nextId = useRef(0);
  questionRef.current = question;
  logStateRef.current = log;

  useEffect(() => {
    inputRef.current?.focus();
    return () => {
      recRef.current?.stop();
      ctlRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight });
  }, [log]);

  async function ask(text?: string) {
    const q = (text ?? questionRef.current).trim();
    // Lê o estado atual por ref: ask() também é chamado pelo fim do ditado, com closure antiga
    const current = logStateRef.current;
    if (!q || current.some((e) => e.status === "loading")) return;
    const recent = current
      .filter((e) => e.status === "done" && e.answer)
      .map((e) => ({ q: e.q, options: e.answer!.options.map((o) => o.en) }));
    setQuestion("");
    const id = ++nextId.current;
    setLog((l) => [...l, { id, q, status: "loading" }]);
    const c = new AbortController();
    ctlRef.current = c;
    try {
      const answer = await askHelper(settings, config, { question: q, lastTutorLine, draft, recent }, c.signal);
      setLog((l) => l.map((e) => (e.id === id ? { ...e, status: "done", answer } : e)));
    } catch (e) {
      const msg = isCancelled(e) ? "Pergunta cancelada." : e instanceof Error ? e.message : String(e);
      setLog((l) => l.map((x) => (x.id === id ? { ...x, status: "error", error: msg } : x)));
    } finally {
      inputRef.current?.focus();
    }
  }

  async function toggleMic() {
    if (recording) {
      stoppedByUser.current = true;
      recRef.current?.stop();
      return;
    }
    setMicError(null);
    stoppedByUser.current = false;
    const prefix = question.trim() ? question.trim() + " " : "";
    try {
      recRef.current = await startRecording(
        {
          onText: (t) => setQuestion(prefix + t),
          onEnd: () => {
            setRecording(false);
            recRef.current = null;
            // Parou de falar no botão: já pergunta
            if (stoppedByUser.current) setTimeout(() => ask(), 0);
          },
          onError: (m) => setMicError(m),
        },
        "pt-BR",
      );
      setRecording(true);
    } catch (e) {
      setMicError(e instanceof Error ? e.message : String(e));
    }
  }

  return (
    <div className="helper">
      <div className="helper-head">
        <span>Ajuda em português · não conta na conversa</span>
        <button className="icon-btn" onClick={onClose} aria-label="Fechar ajuda">✕</button>
      </div>

      {log.length > 0 && (
        <div className="helper-log" ref={logRef}>
          {log.map((e) => (
            <div key={e.id} className="h-entry">
              <div className="h-q">você: {e.q}</div>
              {e.status === "loading" && (
                <div className="h-a muted">
                  Pensando…{" "}
                  <button className="link" onClick={() => ctlRef.current?.abort()}>Cancelar</button>
                </div>
              )}
              {e.status === "error" && <div className="h-err">{e.error}</div>}
              {e.status === "done" && e.answer && (
                <div className="h-a">
                  {e.answer.explanation_pt && <p>{e.answer.explanation_pt}</p>}
                  {e.answer.options.map((o, k) => (
                    <div key={k} className="h-opt">
                      <span className="en">{o.en}</span>
                      <button className="mini" onClick={() => onSpeak(o.en)} aria-label="Ouvir">🔊</button>
                      <button className="use" onClick={() => onUse(o.en)} title="Colocar na sua resposta">Usar</button>
                      {o.note_pt && <span className="note">{o.note_pt}</span>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {micError && <div className="h-err">{micError}</div>}
      <div className="helper-row">
        <input
          ref={inputRef}
          value={question}
          placeholder={recording ? "Ouvindo… fale em português" : 'ex.: como digo "prazo apertado"?'}
          autoComplete="off"
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) {
              e.preventDefault();
              ask();
            }
          }}
        />
        {speechInputSupported() && (
          <button className={`mic ${recording ? "on" : ""}`} onClick={toggleMic} aria-label={recording ? "Parar e perguntar" : "Perguntar falando"}>
            {recording ? "⏹" : "🎤"}
          </button>
        )}
        <button onClick={() => ask()} disabled={busy || !question.trim()}>Perguntar</button>
      </div>
    </div>
  );
}
