import { useCallback, useState } from "react";
import { PATTERNS } from "./scenarios";
import { loadMistakes, saveMistakes } from "./storage";
import type { Feedback, MistakeRecord, Pattern } from "./types";

/** Erros que se repetem ("pontos de atenção"), guardados no aparelho. */

export interface PatternGroup {
  key: Pattern;
  total: number;
  session: number;
  ex: MistakeRecord[];
}

export function aggregate(log: MistakeRecord[], sessionId: string | null): PatternGroup[] {
  const by = new Map<Pattern, PatternGroup>();
  for (const x of log) {
    const key: Pattern = x.p in PATTERNS ? x.p : "other";
    let g = by.get(key);
    if (!g) by.set(key, (g = { key, total: 0, session: 0, ex: [] }));
    g.total++;
    if (sessionId && x.s === sessionId) g.session++;
    g.ex.push(x);
  }
  return [...by.values()].sort((a, b) => (sessionId ? b.session - a.session : 0) || b.total - a.total);
}

/** Os 3 tipos de erro mais frequentes (≥2 vezes), para o tutor ficar de olho */
export function focusText(log: MistakeRecord[]): string {
  return aggregate(log, null)
    .filter((g) => g.total >= 2 && g.key !== "other")
    .slice(0, 3)
    .map((g) => `${g.key} (${g.total}x)`)
    .join(", ");
}

export function useMistakes() {
  const [log, setLog] = useState<MistakeRecord[]>(loadMistakes);

  const record = useCallback((f: Feedback, sessionId: string) => {
    if (!f.mistakes.length) return;
    setLog((prev) => {
      const next = [
        ...prev,
        ...f.mistakes.map((m) => ({ p: m.pattern, o: m.original, c: m.correction, e: m.explanation_pt, s: sessionId, t: Date.now() })),
      ].slice(-500);
      saveMistakes(next);
      return next;
    });
  }, []);

  const clear = useCallback(() => {
    saveMistakes([]);
    setLog([]);
  }, []);

  return { log, record, clear };
}
