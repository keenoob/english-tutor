import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "dev.tutoringles.app",
  appName: "Tutor de Inglês TI",
  webDir: "dist",
  plugins: {
    // No APK, as chamadas fetch passam pela camada nativa do Android: evita bloqueio de CORS
    // (necessário para a API da DeepSeek, que pode não aceitar chamadas vindas de um WebView).
    CapacitorHttp: { enabled: true },
  },
};

export default config;
