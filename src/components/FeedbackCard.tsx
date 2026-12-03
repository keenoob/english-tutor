import { useState } from "react";
import { PATTERNS } from "../scenarios";
import type { Feedback } from "../types";

const TYPE_LABEL: Record<string, string> = {
  grammar: "Gramática",
  vocabulary: "Vocabulário",
  word_choice: "Escolha de palavra",
  fluency: "Naturalidade",
  portuguese: "Português → inglês",
};

function scoreClass(score: number) {
  if (score >= 8) return "good";
  if (score >= 5) return "ok";
  return "low";
}

export default function FeedbackCard({ feedback, onSpeak }: { feedback: Feedback; onSpeak: (t: string) => void }) {
  const [open, setOpen] = useState(true);
  const f = feedback;
  const perfect = f.mistakes.length === 0;

  return (
    <div className="feedback">
      <button className="feedback-head" onClick={() => setOpen(!open)}>
        <span className={`score ${scoreClass(f.score)}`}>{f.score}/10</span>
        <span className="feedback-title">
          {perfect ? "✅ Sem erros!" : `✏️ ${f.mistakes.length} ${f.mistakes.length === 1 ? "correção" : "correções"}`}
        </span>
        <span className="chevron">{open ? "▲" : "▼"}</span>
      </button>

      {open && (
        <div className="feedback-body">
          {f.summary_pt && <p className="summary">{f.summary_pt}</p>}

          {!perfect && (
            <>
              <h4>Versão corrigida</h4>
              <p className="corrected">
                {f.corrected_answer}
                <button className="mini" onClick={() => onSpeak(f.corrected_answer)} aria-label="Ouvir">🔊</button>
              </p>
              <ul className="mistakes">
                {f.mistakes.map((m, i) => (
                  <li key={i}>
                    <span className="tag">{m.pattern && m.pattern !== "other" ? PATTERNS[m.pattern] : TYPE_LABEL[m.type] ?? m.type}</span>
                    <span className="wrong">{m.original}</span> → <span className="right">{m.correction}</span>
                    <div className="explain">{m.explanation_pt}</div>
                  </li>
                ))}
              </ul>
            </>
          )}

          {f.better_phrasings.length > 0 && (
            <>
              <h4>Como um nativo diria</h4>
              <ul className="phrasings">
                {f.better_phrasings.map((p, i) => (
                  <li key={i}>
                    “{p}”
                    <button className="mini" onClick={() => onSpeak(p)} aria-label="Ouvir">🔊</button>
                  </li>
                ))}
              </ul>
            </>
          )}

          {f.vocabulary.length > 0 && (
            <>
              <h4>Vocabulário</h4>
              <ul className="vocab">
                {f.vocabulary.map((v, i) => (
                  <li key={i}>
                    <strong>{v.term}</strong> — {v.meaning_pt}
                    <div className="example">e.g. {v.example}</div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </div>
  );
}
