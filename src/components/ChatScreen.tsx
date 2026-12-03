import { useEffect, useRef, useState } from "react";
import { MODES } from "../scenarios";
import { nextTurn, summarize } from "../tutor";
import { isCancelled } from "../llm";
import { focusText } from "../mistakes";
import { speak, speechInputSupported, startRecording, stopSpeaking, type Recorder } from "../speech";
import FeedbackCard from "./FeedbackCard";
import HelperPanel from "./HelperPanel";
import SummaryView from "./SummaryView";
import type { ChatItem, Feedback, MistakeRecord, SessionConfig, SessionSummary, Settings } from "../types";

interface Props {
  sessionId: string;
  settings: Settings;
  config: SessionConfig;
  mistakeLog: MistakeRecord[];
  onMistakes: (f: Feedback) => void;
  sessionMistakes: number;
  onOpenFocus: () => void;
  onExit: () => void;
  onOpenSettings: () => void;
}

const uid = () => Math.random().toString(36).slice(2, 10);

export default function ChatScreen({
  settings,
  config,
  mistakeLog,
  onMistakes,
  sessionMistakes,
  onOpenFocus,
  onExit,
  onOpenSettings,
}: Props) {
  const [items, setItems] = useState<ChatItem[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [summary, setSummary] = useState<SessionSummary | null>(null);
  const [summarizing, setSummarizing] = useState(false);
  const [helperOpen, setHelperOpen] = useState(false);
  // Pontos fracos de sessões anteriores, fixados no início da sessão para o tutor ficar de olho
  const [focus] = useState(() => focusText(mistakeLog));

  const recorderRef = useRef<Recorder | null>(null);
  const ctlRef = useRef<AbortController | null>(null);
  const startedRef = useRef(false);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const mode = MODES[config.mode];

  const say = (text: string) => speak(text, settings.speechRate).catch(() => undefined);

  async function request(current: ChatItem[]) {
    setLoading(true);
    setError(null);
    const c = new AbortController();
    ctlRef.current = c;
    try {
      const { turn, raw } = await nextTurn(settings, config, current, focus, c.signal);
      const last = current[current.length - 1];
      if (last && last.role === "user") onMistakes(turn.feedback);
      const updated = current.map((it, i) => (i === current.length - 1 && it.role === "user" ? { ...it, feedback: turn.feedback } : it));
      setItems([...updated, { id: uid(), role: "tutor", text: turn.reply, raw }]);
      if (settings.autoSpeak) say(turn.reply);
    } catch (e) {
      if (!isCancelled(e)) setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }

  // Primeira pergunta do tutor (guardado contra execução dupla do StrictMode)
  useEffect(() => {
    if (!startedRef.current) {
      startedRef.current = true;
      request([]);
    }
    return () => {
      ctlRef.current?.abort();
      stopSpeaking();
      recorderRef.current?.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [items, loading, error]);

  function send() {
    const text = input.trim();
    if (!text || loading) return;
    recorderRef.current?.stop();
    stopSpeaking();
    const next = [...items, { id: uid(), role: "user" as const, text }];
    setItems(next);
    setInput("");
    request(next);
  }

  async function toggleMic() {
    if (recording) {
      recorderRef.current?.stop();
      return;
    }
    stopSpeaking();
    setError(null);
    const prefix = input.trim() ? input.trim() + " " : "";
    try {
      recorderRef.current = await startRecording({
        onText: (t) => setInput(prefix + t),
        onEnd: () => {
          setRecording(false);
          recorderRef.current = null;
        },
        onError: (m) => setError(m),
      });
      setRecording(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  function insertSuggestion(text: string) {
    setInput((cur) => (cur.trim() ? cur.replace(/\s+$/, "") + " " + text : text));
    inputRef.current?.focus();
  }

  async function finish() {
    if (!items.some((i) => i.role === "user")) {
      onExit();
      return;
    }
    stopSpeaking();
    recorderRef.current?.stop();
    setSummarizing(true);
    setError(null);
    const c = new AbortController();
    ctlRef.current = c;
    try {
      setSummary(await summarize(settings, config, items, focus, c.signal));
    } catch (e) {
      if (!isCancelled(e)) setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSummarizing(false);
    }
  }

  const lastIsUser = items.length > 0 && items[items.length - 1].role === "user";
  const lastTutorLine = [...items].reverse().find((i) => i.role === "tutor")?.text ?? "";

  if (summary) {
    return (
      <div className="screen">
        <SummaryView summary={summary} settings={settings} config={config} items={items} focus={focus} onSpeak={say} onClose={onExit} />
      </div>
    );
  }

  return (
    <div className="screen chat">
      <header className="topbar">
        <button className="icon-btn" onClick={onExit} aria-label="Voltar">←</button>
        <div className="chat-title">
          <strong>{mode.emoji} {mode.title}</strong>
          <small>{config.seniority} {config.role} · {config.level}</small>
        </div>
        <button className="focus-btn" onClick={onOpenFocus} aria-label="Pontos de atenção" title="Pontos de atenção">
          ⚑{sessionMistakes > 0 && <span className="badge">{sessionMistakes}</span>}
        </button>
        <button className="icon-btn" onClick={onOpenSettings} aria-label="Configurações">⚙️</button>
      </header>

      <div className="messages" ref={listRef}>
        {items.map((it) =>
          it.role === "tutor" ? (
            <div key={it.id} className="bubble tutor">
              <p>{it.text}</p>
              <button className="mini" onClick={() => say(it.text)} aria-label="Ouvir novamente">🔊</button>
            </div>
          ) : (
            <div key={it.id} className="user-block">
              <div className="bubble user"><p>{it.text}</p></div>
              {it.feedback && <FeedbackCard feedback={it.feedback} onSpeak={say} />}
            </div>
          ),
        )}
        {(loading || summarizing) && (
          <div className="bubble tutor typing">
            <span /><span /><span />
            {summarizing && <small className="muted">montando seu relatório…</small>}
            <button className="link" onClick={() => ctlRef.current?.abort()}>Parar</button>
          </div>
        )}
        {error && (
          <div className="error">
            {error}
            {!loading && (lastIsUser || items.length === 0) && <button onClick={() => request(items)}>Tentar novamente</button>}
          </div>
        )}
      </div>

      <div className="composer">
        {helperOpen && (
          <HelperPanel
            settings={settings}
            config={config}
            lastTutorLine={lastTutorLine}
            draft={input.trim()}
            onUse={insertSuggestion}
            onSpeak={say}
            onClose={() => setHelperOpen(false)}
          />
        )}
        <textarea
          ref={inputRef}
          value={input}
          rows={2}
          placeholder={recording ? "Ouvindo... fale em inglês" : "Responda em inglês..."}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
        />
        <div className="composer-actions">
          {speechInputSupported() && (
            <button className={`mic ${recording ? "on" : ""}`} onClick={toggleMic} aria-label={recording ? "Parar gravação" : "Falar"}>
              {recording ? "⏹" : "🎤"}
            </button>
          )}
          <button
            className={helperOpen ? "help on" : "help"}
            onClick={() => setHelperOpen(!helperOpen)}
            aria-pressed={helperOpen}
            title="Perguntar em português sem interromper a conversa"
          >
            PT? Ajuda
          </button>
          <button className="primary" onClick={send} disabled={loading || summarizing || !input.trim()}>Enviar</button>
        </div>
        <button className="link" onClick={finish} disabled={loading || summarizing}>
          {summarizing ? "Gerando relatório..." : "Finalizar e ver relatório"}
        </button>
      </div>
    </div>
  );
}
