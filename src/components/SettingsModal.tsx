import { useState } from "react";
import { MODELS, PROVIDERS } from "../scenarios";
import type { Provider, Settings } from "../types";

interface Props {
  settings: Settings;
  onSave: (s: Settings) => void;
  onClose: () => void;
}

const KEY_INFO: Record<Provider, { label: string; placeholder: string; url: string; site: string }> = {
  anthropic: {
    label: "Chave da API Anthropic",
    placeholder: "sk-ant-...",
    url: "https://console.anthropic.com/settings/keys",
    site: "console.anthropic.com",
  },
  deepseek: {
    label: "Chave da API DeepSeek",
    placeholder: "sk-...",
    url: "https://platform.deepseek.com/api_keys",
    site: "platform.deepseek.com",
  },
};

export default function SettingsModal({ settings, onSave, onClose }: Props) {
  const [s, setS] = useState(settings);
  const p = s.provider;
  const info = KEY_INFO[p];
  const keyField = p === "deepseek" ? "deepseekKey" : "anthropicKey";
  const modelField = p === "deepseek" ? "deepseekModel" : "anthropicModel";

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-label="Configurações" onClick={(e) => e.stopPropagation()}>
        <h2>Configurações</h2>

        <label>
          Provedor de IA
          <select value={p} onChange={(e) => setS({ ...s, provider: e.target.value as Provider })}>
            {PROVIDERS.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}
          </select>
          {p === "deepseek" && (
            <small>
              No DeepSeek o formato das respostas não é garantido: se vier quebrado, o app repete a pergunta uma vez.
              No navegador a chamada pode ser bloqueada (CORS); no APK funciona.
            </small>
          )}
        </label>

        <label>
          {info.label}
          <input
            type="password"
            value={s[keyField]}
            placeholder={info.placeholder}
            autoComplete="off"
            onChange={(e) => setS({ ...s, [keyField]: e.target.value.trim() })}
          />
          <small>
            Crie em <a href={info.url} target="_blank" rel="noreferrer">{info.site}</a>. Fica salva só neste aparelho.
          </small>
        </label>

        <label>
          Modelo
          {p === "anthropic" ? (
            <select value={s.anthropicModel} onChange={(e) => setS({ ...s, anthropicModel: e.target.value })}>
              {MODELS.anthropic.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
            </select>
          ) : (
            <>
              <input
                list="deepseek-models"
                value={s[modelField]}
                onChange={(e) => setS({ ...s, deepseekModel: e.target.value.trim() })}
              />
              <datalist id="deepseek-models">
                {MODELS.deepseek.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
              </datalist>
              <small>Os nomes de modelo da DeepSeek mudam com o tempo; confira em api-docs.deepseek.com.</small>
            </>
          )}
        </label>

        <label className="row">
          <input type="checkbox" checked={s.autoSpeak} onChange={(e) => setS({ ...s, autoSpeak: e.target.checked })} />
          Ler as perguntas em voz alta
        </label>

        <label>
          Velocidade da voz: {s.speechRate.toFixed(2)}x
          <input
            type="range"
            min={0.6}
            max={1.3}
            step={0.05}
            value={s.speechRate}
            onChange={(e) => setS({ ...s, speechRate: Number(e.target.value) })}
          />
        </label>

        <div className="modal-actions">
          <button onClick={onClose}>Cancelar</button>
          <button
            className="primary"
            onClick={() => {
              onSave({ ...s, deepseekModel: s.deepseekModel || "deepseek-chat" });
              onClose();
            }}
          >
            Salvar
          </button>
        </div>
      </div>
    </div>
  );
}
