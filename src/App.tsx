import { useState } from "react";
import SetupScreen from "./components/SetupScreen";
import ChatScreen from "./components/ChatScreen";
import SettingsModal from "./components/SettingsModal";
import FocusDrawer from "./components/FocusDrawer";
import { activeKey, loadConfig, loadSettings, saveConfig, saveSettings } from "./storage";
import { useMistakes } from "./mistakes";
import type { SessionConfig, Settings } from "./types";

export default function App() {
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const [config, setConfig] = useState<SessionConfig>(loadConfig);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [showSettings, setShowSettings] = useState(() => !activeKey(loadSettings()));
  const [showFocus, setShowFocus] = useState(false);
  const mistakes = useMistakes();

  function updateSettings(s: Settings) {
    setSettings(s);
    saveSettings(s);
  }

  function start(cfg: SessionConfig) {
    if (!activeKey(settings)) {
      setShowSettings(true);
      return;
    }
    setConfig(cfg);
    saveConfig(cfg);
    setSessionId(Date.now().toString(36));
  }

  const sessionCount = sessionId ? mistakes.log.filter((x) => x.s === sessionId).length : 0;

  return (
    <div className="app">
      {sessionId ? (
        <ChatScreen
          key={sessionId}
          sessionId={sessionId}
          settings={settings}
          config={config}
          mistakeLog={mistakes.log}
          onMistakes={(f) => mistakes.record(f, sessionId)}
          sessionMistakes={sessionCount}
          onOpenFocus={() => setShowFocus(true)}
          onExit={() => setSessionId(null)}
          onOpenSettings={() => setShowSettings(true)}
        />
      ) : (
        <SetupScreen
          initial={config}
          onStart={start}
          onOpenSettings={() => setShowSettings(true)}
          totalMistakes={mistakes.log.length}
          onOpenFocus={() => setShowFocus(true)}
        />
      )}
      {showSettings && <SettingsModal settings={settings} onSave={updateSettings} onClose={() => setShowSettings(false)} />}
      {showFocus && (
        <FocusDrawer
          log={mistakes.log}
          sessionId={sessionId}
          settings={settings}
          level={config.level}
          onClear={mistakes.clear}
          onClose={() => setShowFocus(false)}
        />
      )}
    </div>
  );
}
