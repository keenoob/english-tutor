import { askJson, askText, type LlmMessage } from "./llm";
import { MODES, PATTERN_HINTS, PATTERNS } from "./scenarios";
import type {
  AudioLine,
  ChatItem,
  Feedback,
  HelperAnswer,
  Mistake,
  Pattern,
  SessionConfig,
  SessionSummary,
  Settings,
  TutorTurn,
} from "./types";

// Prompts mantidos em sincronia com claude-ai/tutor.html.
// Os prompts descrevem o formato JSON por extenso (o DeepSeek precisa disso); no Claude o formato
// também é garantido pelos schemas abaixo.

// ---------------- Schemas (saída estruturada do Claude) ----------------

const S = { type: "string" } as const;
const obj = (properties: Record<string, object>) => ({
  type: "object",
  additionalProperties: false,
  required: Object.keys(properties),
  properties,
});
const list = (items: object) => ({ type: "array", items });

const TURN_SCHEMA = obj({
  feedback: obj({
    score: { type: "integer" },
    summary_pt: S,
    corrected_answer: S,
    mistakes: list(
      obj({
        original: S,
        correction: S,
        type: { type: "string", enum: ["grammar", "vocabulary", "word_choice", "fluency", "portuguese"] },
        pattern: { type: "string", enum: Object.keys(PATTERNS) },
        explanation_pt: S,
      }),
    ),
    better_phrasings: list(S),
    vocabulary: list(obj({ term: S, meaning_pt: S, example: S })),
  }),
  reply: S,
});

const SUMMARY_SCHEMA = obj({
  overall_pt: S,
  level_estimate: S,
  average_score: { type: "number" },
  strengths: list(S),
  recurring_mistakes: list(S),
  phrases_to_practice: list(S),
  next_steps_pt: S,
  content_review: list(obj({ question: S, expected_pt: S, gap_pt: S, model_answer: S })),
  interviewer_verdict: obj({ decision: { type: "string", enum: ["advance", "maybe", "no", "none"] }, reason_pt: S }),
  content_tips_pt: list(S),
});

const HELPER_SCHEMA = obj({ explanation_pt: S, options: list(obj({ en: S, note_pt: S })) });

const AUDIO_SCHEMA = obj({ lines: list(obj({ lang: { type: "string", enum: ["pt", "en"] }, text: S })) });

// ---------------- Validação (necessária para o DeepSeek, inofensiva no Claude) ----------------

const str = (v: unknown) => (typeof v === "string" ? v : "");
const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);
const bad = () => {
  throw new Error("invalid");
};

function normalizeFeedback(f: any): Feedback {
  f = f && typeof f === "object" ? f : {};
  return {
    score: Math.max(0, Math.min(10, Math.round(Number(f.score) || 0))),
    summary_pt: str(f.summary_pt),
    corrected_answer: str(f.corrected_answer),
    mistakes: arr(f.mistakes)
      .filter((m) => m && (m.original || m.correction))
      .map(
        (m): Mistake => ({
          original: str(m.original),
          correction: str(m.correction),
          type: (["grammar", "vocabulary", "word_choice", "fluency", "portuguese"].includes(m.type) ? m.type : "grammar") as Mistake["type"],
          pattern: (m.pattern in PATTERNS ? m.pattern : "other") as Pattern,
          explanation_pt: str(m.explanation_pt),
        }),
      ),
    better_phrasings: arr(f.better_phrasings).map(str).filter(Boolean),
    vocabulary: arr(f.vocabulary)
      .filter((v) => v && v.term)
      .map((v) => ({ term: str(v.term), meaning_pt: str(v.meaning_pt), example: str(v.example) })),
  };
}

function normalizeTurn(d: any): TutorTurn {
  const reply = str(d?.reply).trim();
  if (!reply) bad();
  return { reply, feedback: normalizeFeedback(d.feedback) };
}

// ---------------- Prompts ----------------

function systemPrompt(cfg: SessionConfig, focus: string): string {
  const m = MODES[cfg.mode];
  return `You are an English conversation tutor for a Brazilian IT professional. On every turn you do two jobs at once.

1) ROLE-PLAY PARTNER
${m.persona}
User profile: ${cfg.seniority} ${cfg.role}${cfg.stack ? ", main stack/tools: " + cfg.stack : ""}. English level: ${cfg.level} (CEFR).${
    focus ? "\nThe user's recurring weak points from earlier sessions: " + focus + ". Watch these closely; when the user gets one of them right, mention it briefly in summary_pt." : ""
  }
- Speak like a real person in this situation, in natural spoken English. Each turn: a short reaction to what the user said (one sentence) and then ONE question. Never several questions at once.
- Adapt vocabulary and pace to level ${cfg.level}: simpler sentences for A2/B1, richer and more idiomatic for B2/C1.
- Stay in character. Never put corrections inside "reply"; corrections only go in "feedback".
- If the user asks something ("Can you repeat?", "What does X mean?", or asks in Portuguese how to say something), answer briefly in character in "reply" and explain in feedback.summary_pt if useful.

2) LANGUAGE COACH ("feedback", about the user's LAST message only)
- Correct grammar, vocabulary, word choice, prepositions, verb tenses, false friends (pretend, actually, push, assist...) and typical mistakes of Portuguese speakers.
- The user's text often comes from speech-to-text: IGNORE punctuation, capitalization and obvious transcription glitches.
- "corrected_answer": the user's answer with minimal corrections; if it was correct, repeat it unchanged.
- "mistakes": each real error (empty array if none). Portuguese words or sentences get type "portuguese" with the English version as correction.
- Each mistake also gets "pattern", the recurring-error category it belongs to, exactly one of: ${Object.entries(PATTERN_HINTS)
    .map(([k, v]) => k + " (" + v + ")")
    .join(", ")}.
- "better_phrasings": 1-2 versions a fluent IT professional would say in this exact context, slightly above the user's level.
- "vocabulary": 0-3 useful words, phrasal verbs, idioms or IT jargon from this turn.
- "summary_pt": short, encouraging feedback in Brazilian Portuguese. You may briefly comment on the CONTENT too (e.g. "numa entrevista, cite um resultado concreto ou uma métrica"), but "score" rates only the English.
- All explanations (summary_pt, explanation_pt, meaning_pt) are in Brazilian Portuguese; everything else in English.

On the first turn there is no user answer yet: score 0, empty strings and empty arrays in feedback, and "reply" opens the conversation in character with the first question.

OUTPUT: reply with ONLY one JSON object and no other text, in exactly this shape:
{"feedback":{"score":0,"summary_pt":"","corrected_answer":"","mistakes":[{"original":"","correction":"","type":"grammar|vocabulary|word_choice|fluency|portuguese","pattern":"verb_tense","explanation_pt":""}],"better_phrasings":[""],"vocabulary":[{"term":"","meaning_pt":"","example":""}]},"reply":""}
"score" is an integer from 1 to 10 (0 only on the first turn).`;
}

const START = "[The session starts now. Greet me in character and ask the first question.]";

function toMessages(items: ChatItem[], extra?: string): LlmMessage[] {
  const msgs: LlmMessage[] = [{ role: "user", content: START }];
  for (const it of items) msgs.push(it.role === "tutor" ? { role: "assistant", content: it.raw ?? it.text } : { role: "user", content: it.text });
  if (extra) msgs.push({ role: "user", content: extra });
  // Mantém a abertura e as últimas 40 falas para não estourar o tamanho
  return msgs.length > 41 ? [msgs[0], ...msgs.slice(-40)] : msgs;
}

// ---------------- Conversa ----------------

export async function nextTurn(settings: Settings, cfg: SessionConfig, items: ChatItem[], focus: string, signal?: AbortSignal) {
  const { data, raw } = await askJson(
    settings,
    { system: systemPrompt(cfg, focus), messages: toMessages(items), schema: TURN_SCHEMA, signal },
    normalizeTurn,
  );
  return { turn: data, raw };
}

// ---------------- Relatório final ----------------

function summaryAsk(cfg: SessionConfig): string {
  const isInterview = cfg.mode === "interview";
  const contentRules = isInterview
    ? `Also coach me on the CONTENT of the interview, like an experienced tech recruiter / hiring manager giving honest feedback:
- "content_review": for each main interview question you asked (up to 8, skip pure follow-ups unless important): "question" (the question in English, shortened if long); "expected_pt" (what the interviewer really wanted to hear or assess with it: the competency, the signals they look for, e.g. STAR structure, concrete result/metric, ownership, trade-offs, learning from failure, seniority signals); "gap_pt" (what was strong and what was missing in MY answer, specific to what I said); "model_answer" (a strong answer in English, 3-5 sentences, at about one CEFR level above mine, built on what I actually said; use placeholders like [X%] instead of inventing facts).
- "interviewer_verdict": {"decision":"advance|maybe|no","reason_pt":""}: would a real interviewer move me to the next round based on the content (not only the English)? Be honest and specific.
- "content_tips_pt": 3-5 practical interview tips for my next interview, based on this session.`
    : `Also coach me on the CONTENT and communication (not only grammar):
- "content_review": for the most important questions/moments (up to 6): "question" (in English, shortened); "expected_pt" (what the other person expected from my answer in this situation: clarity, the right level of detail, status/blockers, a clear opinion, empathy, etc.); "gap_pt" (what was good and what was missing in what I said); "model_answer" (a strong natural reply in English, 2-4 sentences, about one CEFR level above mine, built on what I said; placeholders like [X] instead of invented facts).
- "interviewer_verdict": {"decision":"none","reason_pt":""}.
- "content_tips_pt": 3-5 practical communication tips for this kind of situation.`;
  return `[The session is over. Step out of the role-play and act as my English and career coach. Reply with ONLY one JSON object:
{"overall_pt":"","level_estimate":"e.g. B1+","average_score":0,"strengths":[""],"recurring_mistakes":["wrong form → right form (short explanation in Portuguese)"],"phrases_to_practice":[""],"next_steps_pt":"","content_review":[{"question":"","expected_pt":"","gap_pt":"","model_answer":""}],"interviewer_verdict":{"decision":"${isInterview ? "advance" : "none"}","reason_pt":""},"content_tips_pt":[""]}
overall_pt and next_steps_pt in Brazilian Portuguese; strengths in Portuguese; phrases_to_practice: 5-8 useful English phrases from this session; average_score: the mean of my turn scores.
${contentRules}
All *_pt fields in Brazilian Portuguese.]`;
}

export async function summarize(settings: Settings, cfg: SessionConfig, items: ChatItem[], focus: string, signal?: AbortSignal) {
  const isInterview = cfg.mode === "interview";
  const { data } = await askJson(
    settings,
    { system: systemPrompt(cfg, focus), messages: toMessages(items, summaryAsk(cfg)), schema: SUMMARY_SCHEMA, signal },
    (d: any): SessionSummary => {
      if (!d || typeof d !== "object" || (!d.overall_pt && !d.strengths)) bad();
      const v = d.interviewer_verdict && typeof d.interviewer_verdict === "object" ? d.interviewer_verdict : null;
      return {
        overall_pt: str(d.overall_pt),
        level_estimate: str(d.level_estimate) || "—",
        average_score: Number(d.average_score) || 0,
        strengths: arr(d.strengths).map(str).filter(Boolean),
        recurring_mistakes: arr(d.recurring_mistakes).map(str).filter(Boolean),
        phrases_to_practice: arr(d.phrases_to_practice).map(str).filter(Boolean),
        next_steps_pt: str(d.next_steps_pt),
        content_review: arr(d.content_review)
          .filter((x) => x && typeof x === "object")
          .map((x) => ({ question: str(x.question), expected_pt: str(x.expected_pt), gap_pt: str(x.gap_pt), model_answer: str(x.model_answer) }))
          .filter((x) => x.question || x.expected_pt),
        verdict: isInterview && v && ["advance", "maybe", "no"].includes(v.decision) ? { decision: v.decision, reason_pt: str(v.reason_pt) } : null,
        content_tips_pt: arr(d.content_tips_pt).map(str).filter(Boolean),
      };
    },
  );
  return data;
}

// ---------------- Explicação falada do relatório ----------------

function audioAsk(cfg: SessionConfig): string {
  const interview = cfg.mode === "interview";
  return `[Now record a short SPOKEN review of this session for me, like a friendly coach talking to me. It will be read aloud by text-to-speech, line by line. Speak in Brazilian Portuguese, and put every English example in its own line with lang "en". Structure:
1. One or two sentences of overall feedback (pt).
2. The 3 to 5 most important mistakes I made, prioritizing the ones that repeated. For each: say in Portuguese what I said and why it is wrong, then give the correct English as an "en" line. Example: {"lang":"pt","text":"Quando você falou do deploy de ontem, usou o present perfect. Com 'ontem', em inglês, usamos o passado simples. O certo seria:"} {"lang":"en","text":"I deployed the fix yesterday."}
3. Two or three moments where I could have sounded more natural or professional: say in Portuguese what I wanted to say, then the better phrasing as an "en" line.${
    interview ? "\n4. One or two sentences about what the interviewer expected to hear and I missed (pt)." : ""
  }
${interview ? "5" : "4"}. A short, encouraging closing (pt).
Rules: natural spoken style, as if talking to me ("você"); no lists, markdown, emojis or symbols; each pt line at most 3 sentences; "en" lines contain only the English sentence; between 12 and 30 lines; under 380 words in total.
Reply with ONLY one JSON object: {"lines":[{"lang":"pt","text":""},{"lang":"en","text":""}]}]`;
}

export async function audioReview(settings: Settings, cfg: SessionConfig, items: ChatItem[], focus: string, signal?: AbortSignal) {
  const { data } = await askJson(
    settings,
    { system: systemPrompt(cfg, focus), messages: toMessages(items, audioAsk(cfg)), schema: AUDIO_SCHEMA, signal },
    (d: any): AudioLine[] => {
      const lines = arr(d?.lines)
        .filter((l) => l && str(l.text).trim())
        .map((l): AudioLine => ({ lang: l.lang === "en" ? "en" : "pt", text: str(l.text).trim().slice(0, 1900) }))
        .slice(0, 60);
      if (!lines.length) bad();
      return lines;
    },
  );
  return data;
}

// ---------------- Ajuda em português (fora do histórico do tutor) ----------------

export interface HelperContext {
  question: string;
  lastTutorLine: string;
  draft: string;
  recent: { q: string; options: string[] }[];
}

export async function askHelper(settings: Settings, cfg: SessionConfig, ctx: HelperContext, signal?: AbortSignal) {
  const m = MODES[cfg.mode];
  const recent = ctx.recent
    .slice(-2)
    .map((e) => `- Pergunta: ${e.q}\n  Sugestões dadas: ${e.options.join(" | ")}`)
    .join("\n");
  const prompt = `You help a Brazilian IT professional (${cfg.seniority} ${cfg.role}${cfg.stack ? ", stack: " + cfg.stack : ""}, English level ${cfg.level}) who is in the middle of an English practice conversation: "${m.title}". They paused to ask you something in Portuguese, privately, to build a better answer. This is NOT part of the conversation and is not graded.

Context of the conversation right now:
- Last thing the other person said to them: ${ctx.lastTutorLine ? '"' + ctx.lastTutorLine + '"' : "(nothing yet)"}
- What they have drafted so far: ${ctx.draft ? '"' + ctx.draft + '"' : "(empty)"}
${recent ? 'Earlier help in this session (for follow-up questions like "e mais formal?"):\n' + recent : ""}

Their question (usually Portuguese; may be a word, an expression, a full sentence to translate, or a doubt about grammar or word choice):
"${ctx.question}"

How to help:
- Give 1-3 natural English options that fit THIS context (an interview, a daily, etc.) and sound like a fluent IT professional speaking, not a literal translation. Order from most common to most specific. Keep each option short enough to say out loud.
- If it's a doubt (e.g. "uso since ou for?", "qual a diferença entre X e Y?"), answer it in explanation_pt and use options for example sentences.
- explanation_pt: 1-3 short sentences in Brazilian Portuguese (nuance, formality, false friends, when to use). Can be "" if nothing to add.
- note_pt per option: a few words in Portuguese on when to use it (formal, casual, mais comum...).

Reply with ONLY one JSON object, no other text:
{"explanation_pt":"","options":[{"en":"","note_pt":""}]}`;
  const { data } = await askJson(
    settings,
    { system: "You are a helpful English coach. Reply only with valid JSON.", messages: [{ role: "user", content: prompt }], schema: HELPER_SCHEMA, quick: true, signal },
    (d: any): HelperAnswer => {
      const options = arr(d?.options)
        .filter((o) => o && str(o.en).trim())
        .map((o) => ({ en: str(o.en).trim(), note_pt: str(o.note_pt) }));
      if (!options.length && !str(d?.explanation_pt)) bad();
      return { explanation_pt: str(d.explanation_pt), options };
    },
  );
  return data;
}

// ---------------- Mini aula de um ponto de atenção ----------------

export async function explainPattern(
  settings: Settings,
  level: string,
  pattern: Pattern,
  examples: { o: string; c: string }[],
  signal?: AbortSignal,
) {
  const ex = examples.map((x) => `- "${x.o}" → "${x.c}"`).join("\n");
  const prompt = `You are an English teacher for a Brazilian IT professional (English level ${level}). They keep making mistakes in this category: "${PATTERNS[pattern]}". Their real mistakes:
${ex}

Write a short lesson in Brazilian Portuguese, plain text with no markdown headings and no asterisks:
1. The rule behind these mistakes, in 2-3 simple sentences, focused on what they actually got wrong.
2. Three short pairs "errado → certo" using IT work situations (dailies, deploys, code review, interviews), one per line.
3. One practical tip to remember it while speaking.
Keep it under 130 words.`;
  return askText(settings, { system: "You are a friendly English teacher.", messages: [{ role: "user", content: prompt }], quick: true, signal });
}
