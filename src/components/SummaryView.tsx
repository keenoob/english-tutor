import { useRef, useState } from "react";
import AudioReview from "./AudioReview";
import { reportPdf, VERDICT_PT } from "../pdf";
import { saveFile } from "../files";
import type { AudioLine, ChatItem, SessionConfig, SessionSummary, Settings } from "../types";

interface Props {
  summary: SessionSummary;
  settings: Settings;
  config: SessionConfig;
  items: ChatItem[];
  focus: string;
  onSpeak: (text: string) => void;
  onClose: () => void;
}

export default function SummaryView({ summary, settings, config, items, focus, onSpeak, onClose }: Props) {
  const [audio, setAudio] = useState<AudioLine[] | null>(null);
  const [pdfStatus, setPdfStatus] = useState("");
  const date = useRef(new Date()).current;
  const isInterview = config.mode === "interview";
  const answers = items.filter((i) => i.role === "user").length;
  const hasContent = summary.verdict || summary.content_review.length > 0 || summary.content_tips_pt.length > 0;

  async function exportPdf() {
    setPdfStatus("Gerando PDF…");
    try {
      const bytes = reportPdf({ summary, config, items, date, audio });
      const ymd = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
      await saveFile(`relatorio-tutor-${config.mode}-${ymd}.pdf`, bytes, "application/pdf");
      setPdfStatus("");
    } catch (e) {
      // Fechar a janela de compartilhar no Android também cai aqui
      const msg = e instanceof Error ? e.message : String(e);
      setPdfStatus(/cancel/i.test(msg) ? "" : "Não foi possível salvar o PDF: " + msg);
    }
  }

  const list = (title: string, xs: string[]) =>
    xs.length > 0 && (
      <>
        <h4>{title}</h4>
        <ul>{xs.map((s, i) => <li key={i}>{s}</li>)}</ul>
      </>
    );

  return (
    <div className="summary-view">
      <h2>📊 Relatório da sessão</h2>
      <div className="stats">
        <div><span>Nível estimado</span><strong>{summary.level_estimate}</strong></div>
        <div><span>Nota média</span><strong>{summary.average_score.toFixed(1)}</strong></div>
        <div><span>Respostas</span><strong>{answers}</strong></div>
      </div>
      <p>{summary.overall_pt}</p>

      <AudioReview settings={settings} config={config} items={items} focus={focus} lines={audio} onLines={setAudio} />

      {list("👍 Pontos fortes", summary.strengths)}
      {list("🔁 Erros recorrentes", summary.recurring_mistakes)}

      {summary.phrases_to_practice.length > 0 && (
        <>
          <h4>🗣️ Frases para praticar</h4>
          <ul className="phrasings">
            {summary.phrases_to_practice.map((s, i) => (
              <li key={i}>“{s}” <button className="mini" onClick={() => onSpeak(s)} aria-label="Ouvir">🔊</button></li>
            ))}
          </ul>
        </>
      )}

      {summary.next_steps_pt && (
        <>
          <h4>➡️ Próximos passos</h4>
          <p>{summary.next_steps_pt}</p>
        </>
      )}

      {hasContent && (
        <h3 className="report-sub">{isInterview ? "Além do inglês: o conteúdo da entrevista" : "Além do inglês: o conteúdo das respostas"}</h3>
      )}
      {summary.verdict && (
        <div className={`verdict ${summary.verdict.decision}`}>
          <strong>{VERDICT_PT[summary.verdict.decision]}</strong>
          {summary.verdict.reason_pt && <p>{summary.verdict.reason_pt}</p>}
        </div>
      )}
      {summary.content_review.length > 0 && (
        <>
          <h4>{isInterview ? "🎯 O que o entrevistador esperava ouvir" : "🎯 O que se esperava da sua resposta"}</h4>
          {summary.content_review.map((q, i) => (
            <div key={i} className="qreview">
              <div className="q">{i + 1}. {q.question}</div>
              {q.expected_pt && <p><b>{isInterview ? "O que ele queria avaliar: " : "O que se esperava: "}</b>{q.expected_pt}</p>}
              {q.gap_pt && <p><b>Sua resposta: </b>{q.gap_pt}</p>}
              {q.model_answer && (
                <div className="model">
                  <div className="model-top">
                    <small>Resposta modelo</small>
                    <button className="mini" onClick={() => onSpeak(q.model_answer)} aria-label="Ouvir">🔊</button>
                  </div>
                  <p>{q.model_answer}</p>
                </div>
              )}
            </div>
          ))}
        </>
      )}
      {list(isInterview ? "💡 Dicas para a próxima entrevista" : "💡 Dicas de comunicação", summary.content_tips_pt)}

      <div className="report-actions">
        <button className="primary" onClick={onClose}>Nova sessão</button>
        <button onClick={exportPdf}>⤓ Exportar PDF</button>
        {pdfStatus && <span className="muted" role="status">{pdfStatus}</span>}
      </div>
    </div>
  );
}
