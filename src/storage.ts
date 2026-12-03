import type { MistakeRecord, SessionConfig, Settings } from "./types";

const SETTINGS_KEY = "tutor.settings.v2";
const OLD_SETTINGS_KEY = "tutor.settings.v1";
const CONFIG_KEY = "tutor.lastConfig.v1";
const MISTAKES_KEY = "tutor.mistakes.v1";

export const DEFAULT_SETTINGS: Settings = {
  provider: "anthropic",
  anthropicKey: "",
  anthropicModel: "claude-opus-5-5",
  deepseekKey: "",
  deepseekModel: "deepseek-chat",
  autoSpeak: true,
  speechRate: 1,
};

export const DEFAULT_CONFIG: SessionConfig = {
  mode: "interview",
  role: "Backend Developer",
  seniority: "Pleno",
  stack: "",
  level: "B1",
};

function read(key: string): any {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* armazenamento cheio ou bloqueado: segue sem salvar */
  }
}

export function loadSettings(): Settings {
  const v2 = read(SETTINGS_KEY);
  if (v2) return { ...DEFAULT_SETTINGS, ...v2 };
  // Migra a configuração da versão anterior (só Anthropic)
  const v1 = read(OLD_SETTINGS_KEY);
  if (v1) {
    return {
      ...DEFAULT_SETTINGS,
      anthropicKey: v1.apiKey ?? "",
      anthropicModel: v1.model ?? DEFAULT_SETTINGS.anthropicModel,
      autoSpeak: v1.autoSpeak ?? true,
      speechRate: v1.speechRate ?? 1,
    };
  }
  return DEFAULT_SETTINGS;
}
export const saveSettings = (s: Settings) => write(SETTINGS_KEY, s);

export const loadConfig = (): SessionConfig => ({ ...DEFAULT_CONFIG, ...(read(CONFIG_KEY) ?? {}) });
export const saveConfig = (c: SessionConfig) => write(CONFIG_KEY, c);

export function activeKey(s: Settings): string {
  return s.provider === "deepseek" ? s.deepseekKey : s.anthropicKey;
}

// ---------- Pontos de atenção ----------

export function loadMistakes(): MistakeRecord[] {
  const v = read(MISTAKES_KEY);
  return Array.isArray(v) ? v : [];
}
export function saveMistakes(list: MistakeRecord[]) {
  write(MISTAKES_KEY, list.slice(-500));
}
