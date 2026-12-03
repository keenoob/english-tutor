import Anthropic from "@anthropic-ai/sdk";
import { QUICK_MODEL } from "./scenarios";
import type { Settings } from "./types";

/**
 * Camada de provedor: o resto do app só chama askJson/askText e não sabe se do outro lado está
 * o Claude (Anthropic) ou o DeepSeek.
 *  - Claude: SDK oficial, saída estruturada garantida por JSON schema.
 *  - DeepSeek: API no formato OpenAI com "modo JSON" (pede JSON, mas não garante o formato),
 *    por isso a resposta é validada e, se vier quebrada, a chamada é repetida uma vez.
 */

export interface LlmMessage {
  role: "user" | "assistant";
  content: string;
}

export interface LlmRequest {
  system: string;
  messages: LlmMessage[];
  /** Usa o modelo rápido do provedor (ajuda em PT, mini aulas) */
  quick?: boolean;
  signal?: AbortSignal;
}

export class LlmError extends Error {
  constructor(
    message: string,
    public code: "cancelled" | "auth" | "rate" | "network" | "format" | "other" = "other",
  ) {
    super(message);
  }
}

export const isCancelled = (e: unknown) => e instanceof LlmError && e.code === "cancelled";

// ---------------- API pública ----------------

export async function askJson<T>(
  settings: Settings,
  req: LlmRequest & { schema: object },
  validate: (data: any) => T,
): Promise<{ data: T; raw: string }> {
  if (settings.provider === "deepseek") {
    let lastErr: unknown;
    for (let attempt = 0; attempt < 2; attempt++) {
      const text = await deepseekChat(settings, req, true);
      try {
        const data = validate(parseJson(text));
        return { data, raw: JSON.stringify(data) };
      } catch (e) {
        lastErr = e;
        if (req.signal?.aborted) throw new LlmError("Cancelado.", "cancelled");
      }
    }
    throw lastErr instanceof LlmError ? lastErr : new LlmError("A resposta veio em formato inesperado. Tente de novo.", "format");
  }
  const text = await anthropicCall(settings, req, req.schema);
  try {
    const data = validate(parseJson(text));
    return { data, raw: JSON.stringify(data) };
  } catch {
    throw new LlmError("A resposta veio em formato inesperado. Tente de novo.", "format");
  }
}

export async function askText(settings: Settings, req: LlmRequest): Promise<string> {
  const text = settings.provider === "deepseek" ? await deepseekChat(settings, req, false) : await anthropicCall(settings, req, null);
  return text.trim();
}

// ---------------- Anthropic ----------------

/** Fallback server-side em caso de recusa: suportado em Opus 5.5 e Sonnet 5.5 (não no Haiku). */
function bigModelParams(model: string): Record<string, unknown> {
  if (model === "claude-opus-5-5" || model === "claude-sonnet-5-5") {
    return { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" };
  }
  return {};
}

async function anthropicCall(settings: Settings, req: LlmRequest, schema: object | null): Promise<string> {
  // A chave fica só no aparelho (localStorage) e vai direto para a API da Anthropic.
  const client = new Anthropic({ apiKey: settings.anthropicKey, dangerouslyAllowBrowser: true });
  const model = req.quick ? QUICK_MODEL.anthropic(settings.anthropicModel) : settings.anthropicModel;
  const outputConfig: Record<string, unknown> = {};
  outputConfig.effort = "low"; // conversa precisa ser rápida (no Opus 5.5 e no Haiku 5.5 o padrão seria "medium")
  if (schema) outputConfig.format = { type: "json_schema", schema };
  try {
    const params = {
      model,
      max_tokens: 16000,
      ...bigModelParams(model),
      cache_control: { type: "ephemeral" },
      ...(Object.keys(outputConfig).length ? { output_config: outputConfig } : {}),
      system: req.system,
      messages: req.messages,
    };
    // Cast: alguns campos (fallbacks) podem ser mais novos que os tipos da versão instalada do SDK.
    const response: any = await client.beta.messages.create(params as any, { signal: req.signal });
    if (response.stop_reason === "refusal") throw new LlmError("O modelo recusou responder essa mensagem. Tente reformular.");
    if (response.stop_reason === "max_tokens") throw new LlmError("A resposta foi cortada (limite de tokens). Tente novamente.");
    return (response.content as any[])
      .filter((b) => b.type === "text")
      .map((b) => b.text as string)
      .join("");
  } catch (err) {
    throw anthropicError(err);
  }
}

function anthropicError(err: unknown): Error {
  if (err instanceof LlmError) return err;
  if (err instanceof Anthropic.APIUserAbortError) return new LlmError("Cancelado.", "cancelled");
  if (err instanceof Anthropic.AuthenticationError) return new LlmError("Chave da Anthropic inválida. Confira em Configurações.", "auth");
  if (err instanceof Anthropic.PermissionDeniedError) return new LlmError("Sua chave não tem permissão para esse modelo.", "auth");
  if (err instanceof Anthropic.RateLimitError) return new LlmError("Muitas requisições ou sem créditos. Aguarde um pouco ou verifique seu saldo no Console.", "rate");
  if (err instanceof Anthropic.BadRequestError) return new LlmError(`Requisição inválida: ${err.message}`);
  if (err instanceof Anthropic.APIConnectionError) return new LlmError("Sem conexão com a API. Verifique sua internet.", "network");
  if (err instanceof Anthropic.APIError) return new LlmError(`Erro da API (${err.status}): ${err.message}`);
  return err instanceof Error ? err : new Error(String(err));
}

// ---------------- DeepSeek (formato OpenAI) ----------------

const DEEPSEEK_URL = "https://api.deepseek.com/chat/completions";

async function deepseekChat(settings: Settings, req: LlmRequest, json: boolean): Promise<string> {
  const model = req.quick ? QUICK_MODEL.deepseek(settings.deepseekModel) : settings.deepseekModel;
  let res: Response;
  try {
    res = await fetch(DEEPSEEK_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${settings.deepseekKey}` },
      body: JSON.stringify({
        model,
        messages: [{ role: "system", content: req.system }, ...req.messages],
        ...(json ? { response_format: { type: "json_object" } } : {}),
        max_tokens: 8000,
        stream: false,
      }),
      signal: req.signal,
    });
  } catch (e) {
    if (req.signal?.aborted || (e instanceof DOMException && e.name === "AbortError")) throw new LlmError("Cancelado.", "cancelled");
    throw new LlmError(
      "Não consegui falar com a DeepSeek. Verifique a internet. No navegador, a chamada pode estar sendo bloqueada (CORS); no APK isso não acontece.",
      "network",
    );
  }
  if (!res.ok) {
    let detail = "";
    try {
      const body = await res.json();
      detail = body?.error?.message ?? "";
    } catch {
      /* sem corpo */
    }
    if (res.status === 401) throw new LlmError("Chave da DeepSeek inválida. Confira em Configurações.", "auth");
    if (res.status === 402) throw new LlmError("Saldo insuficiente na conta da DeepSeek.", "rate");
    if (res.status === 429) throw new LlmError("Muitas requisições seguidas na DeepSeek. Aguarde um pouco.", "rate");
    if (res.status >= 500) throw new LlmError("A DeepSeek está instável agora. Tente de novo em instantes.", "network");
    throw new LlmError(`Erro da DeepSeek (${res.status})${detail ? ": " + detail : ""}`);
  }
  const body = await res.json();
  const choice = body?.choices?.[0];
  if (choice?.finish_reason === "length") throw new LlmError("A resposta foi cortada (limite de tokens). Tente novamente.");
  const text: string = choice?.message?.content ?? "";
  if (!text.trim()) throw new LlmError("A resposta veio vazia. Tente de novo.", "format");
  return text;
}

// ---------------- Util ----------------

/** Aceita JSON puro ou JSON dentro de ```json ... ``` ou com texto em volta. */
function parseJson(text: string): any {
  const t = text.trim();
  try {
    return JSON.parse(t);
  } catch {
    const start = t.indexOf("{");
    const end = t.lastIndexOf("}");
    if (start >= 0 && end > start) return JSON.parse(t.slice(start, end + 1));
    throw new LlmError("A resposta veio em formato inesperado. Tente de novo.", "format");
  }
}
