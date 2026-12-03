import { useState } from "react";
import { LEVELS, MODES, ROLES, SENIORITIES } from "../scenarios";
import type { Mode, SessionConfig } from "../types";

interface Props {
  initial: SessionConfig;
  onStart: (cfg: SessionConfig) => void;
  onOpenSettings: () => void;
  totalMistakes: number;
  onOpenFocus: () => void;
}

export default function SetupScreen({ initial, onStart, onOpenSettings, totalMistakes, onOpenFocus }: Props) {
  const [cfg, setCfg] = useState<SessionConfig>(initial);
  const set = <K extends keyof SessionConfig>(k: K, v: SessionConfig[K]) => setCfg((c) => ({ ...c, [k]: v }));

  return (
    <div className="screen setup">
      <header className="topbar">
        <h1>🎙️ Tutor de Inglês TI</h1>
        <button className="icon-btn" onClick={onOpenSettings} aria-label="Configurações">⚙️</button>
      </header>

      <p className="subtitle">Escolha o cenário, responda em inglês (falando ou digitando) e receba correções a cada resposta.</p>

      <section>
        <h2>Cenário</h2>
        <div className="mode-grid">
          {(Object.keys(MODES) as Mode[]).map((m) => (
            <button
              key={m}
              className={`mode-card ${cfg.mode === m ? "selected" : ""}`}
              onClick={() => set("mode", m)}
            >
              <span className="mode-emoji">{MODES[m].emoji}</span>
              <strong>{MODES[m].title}</strong>
              <small>{MODES[m].desc}</small>
            </button>
          ))}
        </div>
      </section>

      <section className="form-grid">
        <label>
          Cargo
          <select value={cfg.role} onChange={(e) => set("role", e.target.value)}>
            {ROLES.map((r) => <option key={r}>{r}</option>)}
          </select>
        </label>
        <label>
          Senioridade
          <select value={cfg.seniority} onChange={(e) => set("seniority", e.target.value)}>
            {SENIORITIES.map((s) => <option key={s}>{s}</option>)}
          </select>
        </label>
        <label>
          Seu nível de inglês
          <select value={cfg.level} onChange={(e) => set("level", e.target.value as SessionConfig["level"])}>
            {LEVELS.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
          </select>
        </label>
        <label>
          Stack / tecnologias (opcional)
          <input
            value={cfg.stack}
            placeholder="ex.: Java, Spring, AWS, Kafka"
            onChange={(e) => set("stack", e.target.value)}
          />
        </label>
      </section>

      <button className="primary big" onClick={() => onStart(cfg)}>Começar sessão</button>
      {totalMistakes > 0 && (
        <button className="focus-btn wide" onClick={onOpenFocus}>
          ⚑ Ver meus pontos de atenção <span className="badge">{totalMistakes}</span>
        </button>
      )}
    </div>
  );
}
