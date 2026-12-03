import { useEffect, useRef, useState } from "react";
import { PATTERNS } from "../scenarios";
import { aggregate, type PatternGroup } from "../mistakes";
import { explainPattern } from "../tutor";
import { isCancelled } from "../llm";
import type { MistakeRecord, Pattern, Settings } from "../types";

interface Props {
  log: MistakeRecord[];
  sessionId: string | null;
  settings: Settings;
  level: string;
  onClear: () => void;
  onClose: () => void;
}

type Lesson = { status: "loading" } | { status: "done"; text: string } | { status: "error"; text: string };

export default function FocusDrawer({ log, sessionId, settings, level, onClear, onClose }: Props) {
  const [lessons, setLessons] = useState<Partial<Record<Pattern, Lesson>>>({});
  const [confirming, setConfirming] = useState(false);
  const ctl = useRef<AbortController | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  const groups = aggregate(log, sessionId);
  const sessionCount = sessionId ? log.filter((x) => x.s === sessionId).length : 0;
  const sessions = new Set(log.map((x) => x.s)).size;
  const max = Math.max(1, ...groups.map((g) => g.total));

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      ctl.current?.abort();
    };
  }, [onClose]);

  async function explain(g: PatternGroup) {
    ctl.current?.abort();
    const c = new AbortController();
    ctl.current = c;
    setLessons((l) => ({ ...l, [g.key]: { status: "loading" } }));
    try {
      const text = await explainPattern(settings, level, g.key, g.ex.slice(-5).map((x) => ({ o: x.o, c: x.c })), c.signal);
      setLessons((l) => ({ ...l, [g.key]: { status: "done", text } }));
    } catch (e) {
      setLessons((l) => {
        const next = { ...l };
        if (isCancelled(e)) delete next[g.key];
        else next[g.key] = { status: "error", text: e instanceof Error ? e.message : String(e) };
        return next;
      });
    }
  }

  return (
    <div className="drawer-wrap" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <aside className="drawer" role="dialog" aria-modal="true" aria-labelledby="focus-title">
        <div className="drawer-head">
          <div>
            <h2 id="focus-title">⚑ Pontos de atenção</h2>
            <p>
              {log.length
                ? `${sessionId ? sessionCount + " nesta sessão · " : ""}${log.length} correções em ${sessions} ${sessions === 1 ? "sessão" : "sessões"}`
                : "Os erros que mais se repetem aparecem aqui, para você ficar de olho."}
            </p>
          </div>
          <button ref={closeRef} className="icon-btn" onClick={onClose} aria-label="Fechar">✕</button>
        </div>

        {!groups.length && (
          <div className="empty">
            Nenhuma correção registrada ainda. Conforme você responde, cada erro é classificado (tempo verbal, preposição,
            artigo…) e os que mais se repetem sobem para o topo.
          </div>
        )}

        {groups.map((g, i) => {
          const lesson = lessons[g.key];
          return (
            <div key={g.key} className={`focus-item ${i < 3 && g.total >= 2 ? "hot" : ""}`}>
              <div className="focus-top">
                <strong>{PATTERNS[g.key]}</strong>
                <span className="focus-count">
                  {sessionId && g.session > 0 && <b>{g.session} hoje · </b>}
                  {g.total}x no total
                </span>
              </div>
              <div className="bar"><i style={{ width: `${Math.round((g.total / max) * 100)}%` }} /></div>
              <small className="muted">Últimos exemplos</small>
              <ul className="mistakes">
                {g.ex.slice(-2).reverse().map((x, k) => (
                  <li key={k}>
                    <span className="wrong">{x.o}</span> → <span className="right">{x.c}</span>
                    {x.e && <div className="explain">{x.e}</div>}
                  </li>
                ))}
              </ul>
              <div>
                <button onClick={() => explain(g)} disabled={lesson?.status === "loading"}>
                  {lesson?.status === "done" ? "Explicar de novo" : "Me explique essa regra"}
                </button>
              </div>
              {lesson && <div className="lesson">{lesson.status === "loading" ? "Pensando…" : lesson.text}</div>}
            </div>
          );
        })}

        {groups.length > 0 &&
          (confirming ? (
            <div className="confirm">
              <span>Apagar todo o histórico de correções?</span>
              <button className="danger" onClick={() => { onClear(); setConfirming(false); }}>Apagar tudo</button>
              <button onClick={() => setConfirming(false)}>Cancelar</button>
            </div>
          ) : (
            <button className="link" onClick={() => setConfirming(true)}>Limpar histórico</button>
          ))}
      </aside>
    </div>
  );
}
