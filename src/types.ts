export type Mode = "interview" | "daily" | "refinement" | "smalltalk";
export type Level = "A2" | "B1" | "B2" | "C1";
export type Provider = "anthropic" | "deepseek";

export type Pattern =
  | "verb_tense"
  | "preposition"
  | "article"
  | "agreement"
  | "questions_negatives"
  | "word_order"
  | "false_friend"
  | "word_choice"
  | "plural_countable"
  | "pronoun"
  | "modal"
  | "portuguese"
  | "register"
  | "other";

export interface SessionConfig {
  mode: Mode;
  role: string;
  seniority: string;
  stack: string;
  level: Level;
}

export interface Settings {
  provider: Provider;
  anthropicKey: string;
  anthropicModel: string;
  deepseekKey: string;
  deepseekModel: string;
  autoSpeak: boolean;
  speechRate: number;
}

export interface Mistake {
  original: string;
  correction: string;
  type: "grammar" | "vocabulary" | "word_choice" | "fluency" | "portuguese";
  pattern: Pattern;
  explanation_pt: string;
}

export interface Vocab {
  term: string;
  meaning_pt: string;
  example: string;
}

export interface Feedback {
  score: number;
  summary_pt: string;
  corrected_answer: string;
  mistakes: Mistake[];
  better_phrasings: string[];
  vocabulary: Vocab[];
}

export interface TutorTurn {
  feedback: Feedback;
  reply: string;
}

export interface ContentReview {
  question: string;
  expected_pt: string;
  gap_pt: string;
  model_answer: string;
}

export type VerdictDecision = "advance" | "maybe" | "no";

export interface SessionSummary {
  overall_pt: string;
  level_estimate: string;
  average_score: number;
  strengths: string[];
  recurring_mistakes: string[];
  phrases_to_practice: string[];
  next_steps_pt: string;
  content_review: ContentReview[];
  verdict: { decision: VerdictDecision; reason_pt: string } | null;
  content_tips_pt: string[];
}

export interface HelperOption {
  en: string;
  note_pt: string;
}

export interface HelperAnswer {
  explanation_pt: string;
  options: HelperOption[];
}

export interface AudioLine {
  lang: "pt" | "en";
  text: string;
}

export interface ChatItem {
  id: string;
  role: "tutor" | "user";
  text: string;
  /** Resposta JSON crua do tutor, reenviada no histórico para manter o formato consistente */
  raw?: string;
  /** Feedback sobre esta resposta do usuário */
  feedback?: Feedback;
}

/** Um erro guardado no histórico de "pontos de atenção" */
export interface MistakeRecord {
  p: Pattern;
  o: string;
  c: string;
  e: string;
  s: string; // id da sessão
  t: number; // timestamp
}
