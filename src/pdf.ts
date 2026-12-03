import { MODES } from "./scenarios";
import type { AudioLine, ChatItem, SessionConfig, SessionSummary } from "./types";

/**
 * Gerador de PDF próprio, sem bibliotecas: fontes padrão do PDF (Helvetica) com codificação
 * WinAnsi, que cobre os acentos do português. Mesmo gerador da versão claude-ai/tutor.html.
 */

// Larguras AFM (1/1000 em) dos caracteres 32..126
const W_R = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,
  667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,
  556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
const W_B = [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,
  722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,
  556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584];
const WIN: Record<string, number> = { "€":128,"‚":130,"ƒ":131,"„":132,"…":133,"†":134,"‡":135,"ˆ":136,"‰":137,"Š":138,"‹":139,"Œ":140,"Ž":142,"‘":145,"’":146,"“":147,"”":148,"•":149,"–":150,"—":151,"˜":152,"™":153,"š":154,"›":155,"œ":156,"ž":158,"Ÿ":159 };
const SUBST: Record<string, string> = { "→":"->", "←":"<-", "⇒":"=>", "≥":">=", "≤":"<=", "≠":"!=", "✓":"", "✗":"" };

type Rgb = [number, number, number];
type Font = "R" | "B" | "I";

function pdfCodes(s: string): number[] {
  const out: number[] = [];
  for (const ch of String(s).normalize("NFC")) {
    if (ch in SUBST) { for (const c of SUBST[ch]) out.push(c.charCodeAt(0)); continue; }
    const cp = ch.codePointAt(0)!;
    if (cp === 9) out.push(32);
    else if (cp < 32) continue;
    else if (cp <= 126) out.push(cp);
    else if (cp >= 160 && cp <= 255) out.push(cp === 160 ? 32 : cp);
    else if (WIN[ch]) out.push(WIN[ch]);
    else if (cp >= 0x2190) continue; // setas, símbolos e emojis: descarta
    else { const b = ch.normalize("NFD").codePointAt(0)!; out.push(b >= 32 && b <= 126 ? b : 63); }
  }
  return out;
}

function charW(c: number, bold: boolean): number {
  const t = bold ? W_B : W_R;
  if (c >= 32 && c <= 126) return t[c - 32];
  if (c >= 192) { const b = String.fromCharCode(c).normalize("NFD").charCodeAt(0); if (b >= 32 && b <= 126) return t[b - 32]; }
  const special: Record<number, number> = { 133: 1000, 145: 278, 146: 278, 147: 333, 148: 333, 149: 350, 150: 556, 151: 1000, 153: 1000, 183: 278 };
  return special[c] || 556;
}

function pdfStr(codes: number[]): string {
  let s = "(";
  for (const c of codes) {
    if (c === 40 || c === 41 || c === 92) s += "\\" + String.fromCharCode(c);
    else if (c > 126) s += "\\" + c.toString(8).padStart(3, "0");
    else s += String.fromCharCode(c);
  }
  return s + ")";
}

interface TextOpts { size?: number; font?: Font; color?: Rgb; indent?: number; bullet?: boolean; lead?: number; after?: number }

function pdfDoc(title: string) {
  const PW = 595.28, PH = 841.89, M = 50, CW = PW - 2 * M;
  const FONT: Record<Font, string> = { R: "F1", B: "F2", I: "F3" };
  const pages: string[][] = [];
  let cur: string[] = [];
  let y = 0;
  const n2 = (v: number) => v.toFixed(2);
  function newPage() { cur = []; pages.push(cur); y = PH - M; }
  newPage();
  function ensure(h: number) { if (y - h < M + 18) newPage(); }
  const wordW = (w: number[], size: number, bold: boolean) => (w.reduce((a, c) => a + charW(c, bold), 0) * size) / 1000;

  function wrap(text: string, size: number, bold: boolean, maxW: number): number[][] {
    const lines: number[][] = [];
    const sp = (charW(32, bold) * size) / 1000;
    for (const para of String(text).split("\n")) {
      const words = pdfCodes(para)
        .reduce<number[][]>((acc, c) => { if (c === 32) acc.push([]); else acc[acc.length - 1].push(c); return acc; }, [[]])
        .filter((w) => w.length);
      let line: number[] = [], lw = 0;
      for (let w of words) {
        let ww = wordW(w, size, bold);
        while (ww > maxW) { // palavra maior que a linha: quebra
          if (line.length) { lines.push(line); line = []; lw = 0; }
          let k = 0, acc = 0;
          while (k < w.length && acc + (charW(w[k], bold) * size) / 1000 <= maxW) { acc += (charW(w[k], bold) * size) / 1000; k++; }
          k = Math.max(k, 1);
          lines.push(w.slice(0, k)); w = w.slice(k);
          ww = wordW(w, size, bold);
        }
        if (!w.length) continue;
        if (line.length && lw + sp + ww > maxW) { lines.push(line); line = []; lw = 0; }
        if (line.length) { line.push(32); lw += sp; }
        line.push(...w); lw += ww;
      }
      lines.push(line);
    }
    return lines;
  }

  function text(t: string, o: TextOpts = {}) {
    const size = o.size ?? 10.5, font = o.font ?? "R", color = o.color ?? [0.12, 0.14, 0.18];
    const indent = o.indent ?? 0, bullet = o.bullet ? 12 : 0, lh = size * (o.lead ?? 1.4);
    wrap(t, size, font === "B", CW - indent - bullet).forEach((ln, i) => {
      ensure(lh); y -= lh;
      const by = y + lh * 0.28;
      if (bullet && i === 0) cur.push(`BT /F1 ${size} Tf ${color.join(" ")} rg ${n2(M + indent)} ${n2(by)} Td ${pdfStr([149])} Tj ET`);
      if (ln.length) cur.push(`BT /${FONT[font]} ${size} Tf ${color.join(" ")} rg ${n2(M + indent + bullet)} ${n2(by)} Td ${pdfStr(ln)} Tj ET`);
    });
    y -= o.after ?? 3;
  }
  const space = (h: number) => { y -= h; };
  function rule() { ensure(14); y -= 7; cur.push(`0.82 0.85 0.9 RG 0.6 w ${M} ${n2(y)} m ${n2(M + CW)} ${n2(y)} l S`); y -= 7; }
  function heading(t: string) { ensure(48); space(8); text(t, { size: 14, font: "B", color: [0.13, 0.27, 0.62], after: 2 }); }
  function label(t: string) { ensure(36); space(4); text(t.toUpperCase(), { size: 8.5, font: "B", color: [0.42, 0.46, 0.54], after: 1 }); }

  function bytes(): Uint8Array {
    const total = pages.length;
    pages.forEach((p, i) => p.push(`BT /F1 8 Tf 0.5 0.53 0.6 rg ${M} 28 Td ${pdfStr(pdfCodes(title + "  ·  página " + (i + 1) + " de " + total))} Tj ET`));
    const objs: string[] = [];
    objs[1] = "<< /Type /Catalog /Pages 2 0 R >>";
    objs[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>";
    objs[4] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>";
    objs[5] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique /Encoding /WinAnsiEncoding >>";
    const kids: string[] = [];
    pages.forEach((p, i) => {
      const po = 7 + i * 2, co = po + 1, stream = p.join("\n");
      kids.push(po + " 0 R");
      objs[po] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> /Contents ${co} 0 R >>`;
      objs[co] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;
    });
    objs[2] = `<< /Type /Pages /Kids [${kids.join(" ")}] /Count ${pages.length} >>`;
    objs[6] = `<< /Title ${pdfStr(pdfCodes(title))} /Producer (Tutor de Ingles TI) >>`;
    let out = "%PDF-1.4\n";
    const offs: number[] = [];
    for (let i = 1; i < objs.length; i++) { offs[i] = out.length; out += `${i} 0 obj\n${objs[i]}\nendobj\n`; }
    const xref = out.length;
    out += `xref\n0 ${objs.length}\n0000000000 65535 f \n`;
    for (let i = 1; i < objs.length; i++) out += String(offs[i]).padStart(10, "0") + " 00000 n \n";
    out += `trailer\n<< /Size ${objs.length} /Root 1 0 R /Info 6 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    const b = new Uint8Array(out.length);
    for (let i = 0; i < out.length; i++) b[i] = out.charCodeAt(i);
    return b;
  }

  return { text, space, rule, heading, label, newPage, bytes };
}

export const VERDICT_PT = {
  advance: "✓ Provavelmente avançaria para a próxima etapa",
  maybe: "~ Talvez avançasse: ficou no limite",
  no: "✗ Provavelmente não avançaria ainda",
} as const;

export interface ReportData {
  summary: SessionSummary;
  config: SessionConfig;
  items: ChatItem[];
  date: Date;
  audio: AudioLine[] | null;
}

export function reportPdf({ summary: r, config: c, items, date, audio }: ReportData): Uint8Array {
  const m = MODES[c.mode], isInterview = c.mode === "interview";
  const MUTED: Rgb = [0.42, 0.46, 0.54], GOOD: Rgb = [0.1, 0.5, 0.28], BAD: Rgb = [0.7, 0.2, 0.22];
  const doc = pdfDoc("Relatório da sessão - " + m.title);
  doc.text("Relatório da sessão", { size: 20, font: "B", after: 2 });
  doc.text(`${m.title}  ·  ${c.seniority} ${c.role}${c.stack ? " (" + c.stack + ")" : ""}  ·  nível de partida ${c.level}`, { size: 10, color: MUTED, after: 0 });
  doc.text(date.toLocaleString("pt-BR", { dateStyle: "long", timeStyle: "short" }), { size: 10, color: MUTED });
  doc.rule();
  const answers = items.filter((i) => i.role === "user").length;
  doc.text(`Nível estimado: ${r.level_estimate}     Nota média: ${r.average_score.toFixed(1)}/10     Respostas: ${answers}`, { size: 11.5, font: "B" });
  if (r.overall_pt) { doc.space(2); doc.text(r.overall_pt); }
  const list = (title: string, xs: string[]) => { if (!xs.length) return; doc.label(title); xs.forEach((t) => doc.text(t, { bullet: true, after: 1 })); };

  doc.heading("Inglês");
  list("Pontos fortes", r.strengths);
  list("Erros recorrentes", r.recurring_mistakes);
  list("Frases para praticar", r.phrases_to_practice.map((p) => "“" + p + "”"));
  if (r.next_steps_pt) { doc.label("Próximos passos"); doc.text(r.next_steps_pt); }

  if (r.verdict || r.content_review.length || r.content_tips_pt.length) {
    doc.heading(isInterview ? "Além do inglês: o conteúdo da entrevista" : "Além do inglês: o conteúdo das respostas");
    if (r.verdict) {
      const col: Rgb = r.verdict.decision === "advance" ? GOOD : r.verdict.decision === "no" ? BAD : [0.6, 0.42, 0.05];
      doc.text(VERDICT_PT[r.verdict.decision], { font: "B", color: col, size: 11.5, after: 1 });
      if (r.verdict.reason_pt) doc.text(r.verdict.reason_pt);
    }
    if (r.content_review.length) {
      doc.label(isInterview ? "O que o entrevistador esperava ouvir" : "O que se esperava da sua resposta");
      r.content_review.forEach((q, i) => {
        doc.space(4);
        doc.text(`${i + 1}. ${q.question}`, { font: "B", size: 11, after: 2 });
        if (q.expected_pt) { doc.text(isInterview ? "O que ele queria avaliar" : "O que se esperava", { font: "B", size: 9, color: MUTED, indent: 12, after: 0 }); doc.text(q.expected_pt, { indent: 12 }); }
        if (q.gap_pt) { doc.text("Sua resposta", { font: "B", size: 9, color: MUTED, indent: 12, after: 0 }); doc.text(q.gap_pt, { indent: 12 }); }
        if (q.model_answer) { doc.text("Resposta modelo", { font: "B", size: 9, color: GOOD, indent: 12, after: 0 }); doc.text(q.model_answer, { font: "I", indent: 12 }); }
      });
    }
    list(isInterview ? "Dicas para a próxima entrevista" : "Dicas de comunicação", r.content_tips_pt);
  }

  if (audio && audio.length) {
    doc.heading("Explicação do tutor");
    audio.forEach((l) => (l.lang === "en" ? doc.text(l.text, { font: "I", color: GOOD, indent: 14 }) : doc.text(l.text)));
  }

  // Transcrição com correções
  doc.newPage();
  doc.text("Transcrição com correções", { size: 14, font: "B", color: [0.13, 0.27, 0.62], after: 6 });
  items.forEach((it) => {
    if (it.role === "tutor") { doc.space(4); doc.text("Tutor", { font: "B", size: 9, color: MUTED, after: 0 }); doc.text(it.text); return; }
    doc.text("Você", { font: "B", size: 9, color: MUTED, after: 0 });
    doc.text(it.text, { indent: 12 });
    const f = it.feedback;
    if (!f) return;
    doc.text(`Nota ${f.score}/10${f.summary_pt ? "  -  " + f.summary_pt : ""}`, { size: 9.5, color: MUTED, indent: 12 });
    if (f.corrected_answer && f.corrected_answer.trim() !== it.text.trim()) {
      doc.text("Versão corrigida", { font: "B", size: 9, color: GOOD, indent: 12, after: 0 });
      doc.text(f.corrected_answer, { indent: 12, color: GOOD });
    }
    f.mistakes.forEach((mk) => doc.text(`${mk.original} -> ${mk.correction}${mk.explanation_pt ? "  (" + mk.explanation_pt + ")" : ""}`, { size: 9.5, bullet: true, indent: 12, after: 1 }));
  });
  return doc.bytes();
}
