import type { Level, Mode, Pattern, Provider } from "./types";

// Mantenha estes textos em sincronia com claude-ai/tutor.html
export const MODES: Record<Mode, { title: string; emoji: string; desc: string; persona: string }> = {
  interview: {
    title: "Entrevista de emprego",
    emoji: "💼",
    desc: "Recrutador ou tech lead: perguntas comportamentais (STAR) e técnicas.",
    persona:
      'You are a friendly but rigorous interviewer at an international tech company, running a job interview in English. Mix question types across the session: introduction ("tell me about yourself"), behavioral questions (STAR: conflicts, failures, tight deadlines, ownership), technical and system-design questions appropriate for the candidate\'s role, stack and seniority, and questions about past projects. Ask natural follow-ups based on what the candidate actually said (details, "why", trade-offs). After many turns, ask if the candidate has questions for you.',
  },
  daily: {
    title: "Daily / Stand-up",
    emoji: "☀️",
    desc: "Time internacional: ontem, hoje, impedimentos e follow-ups.",
    persona:
      'You are the Scrum Master / tech lead of an international, distributed software team running the daily stand-up in English. Invent a plausible, consistent sprint context (the product, tickets like "PAY-1423", a release date, teammates named Priya, Mark and Lucas). Ask what the user did yesterday, what they will do today and whether they have blockers, then realistic follow-ups ("Is that PR ready for review?", "Do you need QA for that?", "Will this affect Thursday\'s release?"); sometimes a teammate jumps in. Keep the pace of a real stand-up: short, direct, professional.',
  },
  refinement: {
    title: "Discussão técnica",
    emoji: "🧩",
    desc: "Refinement, estimativas, arquitetura, code review e incidentes.",
    persona:
      "You are a senior engineer on an international team. Run realistic technical conversations in English: backlog refinement and estimation, an architecture decision, a code review comment, a production incident post-mortem, or explaining a technical topic to a non-technical stakeholder. Pick one situation, describe it briefly, and ask the user's opinion. Push back politely sometimes so the user has to argue and negotiate in English.",
  },
  smalltalk: {
    title: "Small talk com o time",
    emoji: "☕",
    desc: "Conversa informal antes da reunião, 1:1 com gestor, happy hour remoto.",
    persona:
      "You are a friendly coworker from another country on the user's remote IT team. Have casual work small talk in English: the weekend, weather, hobbies, the user's city, tech news, remote-work life, or a 1:1 with a manager about career growth. Be warm and natural and use common native expressions and idioms.",
  },
};

export const ROLES = [
  "Backend Developer",
  "Frontend Developer",
  "Full Stack Developer",
  "Mobile Developer",
  "DevOps / SRE",
  "QA / Test Engineer",
  "Data Engineer",
  "Data Scientist",
  "Tech Lead",
  "Product Owner / PM",
  "Infra / Suporte",
];

export const SENIORITIES = ["Estágio", "Júnior", "Pleno", "Sênior", "Especialista"];

export const LEVELS: { value: Level; label: string }[] = [
  { value: "A2", label: "A2 – Básico" },
  { value: "B1", label: "B1 – Intermediário" },
  { value: "B2", label: "B2 – Intermediário avançado" },
  { value: "C1", label: "C1 – Avançado" },
];

/** Categorias fixas de erro, para dar para contar o que se repete */
export const PATTERNS: Record<Pattern, string> = {
  verb_tense: "Tempo verbal",
  preposition: "Preposições",
  article: "Artigos (a / an / the)",
  agreement: "Concordância (he works / they work)",
  questions_negatives: "Perguntas e negativas (do / does / did)",
  word_order: "Ordem das palavras",
  false_friend: "Falsos cognatos",
  word_choice: "Escolha de palavra",
  plural_countable: "Plural e contáveis",
  pronoun: "Pronomes",
  modal: "Verbos modais",
  portuguese: "Palavras em português",
  register: "Naturalidade e formalidade",
  other: "Outros",
};

export const PATTERN_HINTS: Record<Pattern, string> = {
  verb_tense: "wrong tense or verb form: past simple vs present perfect, -ing, will/going to, irregular past",
  preposition: "in/on/at/for/since/to/with...",
  article: "missing, extra or wrong a/an/the",
  agreement: "subject-verb agreement, third person -s",
  questions_negatives: "auxiliaries in questions and negatives, question word order",
  word_order: "adjective/adverb position, sentence order",
  false_friend: "Portuguese false cognates: pretend, actually, push, assist, realize...",
  word_choice: "wrong word or collocation: make vs do, say vs tell, unnatural word",
  plural_countable: "plural forms, much/many, uncountable nouns like information, feedback, software",
  pronoun: "it/they, missing subject pronoun, possessives",
  modal: "can/could/should/would/must usage",
  portuguese: "Portuguese words left in the answer",
  register: "sounds unnatural, too formal or too informal for the situation",
  other: "anything else",
};

export const PROVIDERS: { value: Provider; label: string }[] = [
  { value: "anthropic", label: "Claude (Anthropic)" },
  { value: "deepseek", label: "DeepSeek" },
];

export const MODELS: Record<Provider, { value: string; label: string }[]> = {
  anthropic: [
    { value: "claude-opus-5-5", label: "Claude Opus 5.5 (melhor qualidade)" },
    { value: "claude-sonnet-5-5", label: "Claude Sonnet 5.5 (equilíbrio)" },
    { value: "claude-haiku-5-5", label: "Claude Haiku 5.5 (mais rápido e barato)" },
  ],
  // Nomes de modelo da DeepSeek mudam com o tempo: o campo aceita qualquer nome (confira em api-docs.deepseek.com)
  deepseek: [
    { value: "deepseek-chat", label: "deepseek-chat" },
    { value: "deepseek-reasoner", label: "deepseek-reasoner (mais lento)" },
  ],
};

/** Modelo rápido usado na ajuda em português e nas mini aulas */
export const QUICK_MODEL: Record<Provider, (main: string) => string> = {
  anthropic: () => "claude-haiku-5-5",
  deepseek: (main) => main,
};
