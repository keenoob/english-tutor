import { Capacitor } from "@capacitor/core";
import { SpeechRecognition } from "@capacitor-community/speech-recognition";
import { TextToSpeech } from "@capacitor-community/text-to-speech";

/**
 * Camada única de voz:
 *  - No navegador usa a Web Speech API (funciona bem no Chrome/Edge, desktop e Android).
 *  - No APK (Capacitor) usa os plugins nativos do Android, pois o WebView não tem reconhecimento de voz.
 */

export const isNative = Capacitor.isNativePlatform();

/** "en-US" para as respostas, "pt-BR" para a ajuda em português e a explicação falada */
export type SpeechLang = "en-US" | "pt-BR";

type WebRecognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: any) => void) | null;
  onerror: ((e: any) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
};

function webRecognitionCtor(): (new () => WebRecognition) | null {
  const w = window as any;
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function speechInputSupported(): boolean {
  return isNative || webRecognitionCtor() !== null;
}

export interface RecorderCallbacks {
  onText: (text: string) => void;
  onEnd: () => void;
  onError: (message: string) => void;
}

export interface Recorder {
  stop(): void;
}

/** Só um microfone por vez: começar um novo (resposta ou ajuda em PT) encerra o anterior. */
let activeRecorder: Recorder | null = null;

export async function startRecording(cb: RecorderCallbacks, lang: SpeechLang = "en-US"): Promise<Recorder> {
  if (activeRecorder) {
    activeRecorder.stop();
    activeRecorder = null;
  }
  let rec: Recorder | null = null;
  const wrapped: RecorderCallbacks = {
    ...cb,
    onEnd: () => {
      if (activeRecorder === rec) activeRecorder = null;
      cb.onEnd();
    },
  };
  rec = await (isNative ? startNative(wrapped, lang) : startWeb(wrapped, lang));
  activeRecorder = rec;
  return rec;
}

function startWeb(cb: RecorderCallbacks, lang: SpeechLang): Recorder {
  const Ctor = webRecognitionCtor();
  if (!Ctor) throw new Error("Seu navegador não suporta reconhecimento de voz (o Firefox não tem). Use o Google Chrome ou digite.");
  const rec = new Ctor();
  rec.lang = lang;
  rec.continuous = true;
  rec.interimResults = true;

  let finalText = "";
  let heardSomething = false;
  let errorShown = false;
  const startedAt = Date.now();
  rec.onresult = (e: any) => {
    heardSomething = true;
    let interim = "";
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i];
      if (r.isFinal) finalText += r[0].transcript + " ";
      else interim += r[0].transcript;
    }
    cb.onText((finalText + interim).trim());
  };
  rec.onerror = (e: any) => {
    if (e.error === "aborted") return;
    if (e.error === "no-speech") return; // tratado no onend, que vem logo depois
    errorShown = true;
    cb.onError(webErrorMessage(e.error));
  };
  rec.onend = () => {
    // Terminou sem reconhecer nada: quase sempre o navegador está ouvindo o dispositivo errado
    // (comum no Linux com PipeWire/PulseAudio) ou o microfone está mudo. Avisa em vez de sumir calado.
    // Ignora toques rápidos (abriu e fechou o microfone sem falar).
    if (!heardSomething && !errorShown && Date.now() - startedAt > 2000) {
      cb.onError(
        "Não reconheci nenhuma fala. Confira se o microfone certo está selecionado no ícone 🎤 da barra de endereço " +
          "e nas configurações de som do sistema, e se ele não está mudo.",
      );
    }
    cb.onEnd();
  };
  try {
    rec.start();
  } catch (e) {
    throw new Error(`Não foi possível iniciar o microfone: ${e instanceof Error ? e.message : String(e)}`);
  }
  return { stop: () => rec.stop() };
}

/** Traduz os códigos da Web Speech API em mensagens que dizem o que fazer. */
function webErrorMessage(code: string): string {
  switch (code) {
    case "not-allowed":
      return "Permissão de microfone negada. Libere o microfone no cadeado da barra de endereço (só funciona em localhost ou HTTPS).";
    case "service-not-allowed":
    case "network":
      // Chromium, Brave, Edge e afins expõem a API, mas o serviço de reconhecimento
      // só atende o Google Chrome. É o caso mais comum no Linux.
      return "O reconhecimento de voz deste navegador não está disponível (comum no Linux com Chromium, Brave ou Edge). Use o Google Chrome, verifique a internet ou digite a resposta.";
    case "audio-capture":
      return "Nenhum microfone encontrado. Confira se ele está conectado e selecionado nas configurações de som do sistema e do navegador.";
    case "language-not-supported":
      return "Este navegador não reconhece voz neste idioma. Use o Google Chrome ou digite.";
    default:
      return `Erro no reconhecimento de voz: ${code}`;
  }
}

async function startNative(cb: RecorderCallbacks, lang: SpeechLang): Promise<Recorder> {
  const { available } = await SpeechRecognition.available();
  if (!available) throw new Error("Reconhecimento de voz indisponível neste aparelho (instale/atualize o app Google).");

  let perm = await SpeechRecognition.checkPermissions();
  if (perm.speechRecognition !== "granted") {
    perm = await SpeechRecognition.requestPermissions();
    if (perm.speechRecognition !== "granted") throw new Error("Permissão de microfone negada.");
  }

  let finished = false;
  const partial = await SpeechRecognition.addListener("partialResults", (data: { matches?: string[] }) => {
    if (data.matches && data.matches[0]) cb.onText(data.matches[0]);
  });
  const state = await SpeechRecognition.addListener("listeningState", (data: { status: string }) => {
    if (data.status === "stopped") finish();
  });

  function finish() {
    if (finished) return;
    finished = true;
    partial.remove();
    state.remove();
    cb.onEnd();
  }

  SpeechRecognition.start({ language: lang, maxResults: 1, partialResults: true, popup: false })
    .then((res) => {
      if (res?.matches?.[0]) cb.onText(res.matches[0]);
    })
    .catch((e: unknown) => {
      cb.onError(`Erro no reconhecimento de voz: ${e instanceof Error ? e.message : String(e)}`);
      finish();
    });

  return {
    stop: () => {
      SpeechRecognition.stop().finally(finish);
    },
  };
}

// ---------- Texto para fala ----------

let readingToken = 0;

function pickVoice(lang: SpeechLang) {
  const voices = window.speechSynthesis.getVoices();
  const prefix = lang.slice(0, 2);
  return (
    voices.find((v) => v.lang === lang && /natural|google|online/i.test(v.name)) ||
    voices.find((v) => v.lang === lang) ||
    voices.find((v) => v.lang.startsWith(prefix))
  );
}

function webUtterance(text: string, lang: SpeechLang, rate: number) {
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang;
  u.rate = rate;
  const v = pickVoice(lang);
  if (v) u.voice = v;
  return u;
}

export async function speak(text: string, rate = 1, lang: SpeechLang = "en-US"): Promise<void> {
  await stopSpeaking();
  if (isNative) {
    await TextToSpeech.speak({ text, lang, rate, pitch: 1, volume: 1, category: "playback" });
    return;
  }
  if (!("speechSynthesis" in window)) return;
  window.speechSynthesis.speak(webUtterance(text, lang, rate));
}

export async function stopSpeaking(): Promise<void> {
  readingToken++;
  if (isNative) {
    await TextToSpeech.stop().catch(() => undefined);
  } else if ("speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}

export function canSpeak() {
  return isNative || "speechSynthesis" in window;
}

/** Pausar só existe na web (o plugin nativo de TTS não tem pausa). */
export const canPause = !isNative;
export function pauseSpeaking() {
  if (!isNative && "speechSynthesis" in window) window.speechSynthesis.pause();
}
export function resumeSpeaking() {
  if (!isNative && "speechSynthesis" in window) window.speechSynthesis.resume();
}

export interface ReadLine {
  text: string;
  lang: SpeechLang;
  rate?: number;
}

/**
 * Lê várias falas em sequência, cada uma no seu idioma.
 * Resolve com true se leu tudo, false se foi interrompida (stopSpeaking ou outra fala).
 */
export async function speakLines(lines: ReadLine[], baseRate: number, onLine: (index: number) => void): Promise<boolean> {
  await stopSpeaking();
  const token = ++readingToken;
  if (isNative) {
    for (let i = 0; i < lines.length; i++) {
      if (token !== readingToken) return false;
      onLine(i);
      const l = lines[i];
      try {
        await TextToSpeech.speak({ text: l.text, lang: l.lang, rate: baseRate * (l.rate ?? 1), pitch: 1, volume: 1, category: "playback" });
      } catch {
        return false;
      }
    }
    return token === readingToken;
  }
  if (!("speechSynthesis" in window)) return false;
  return new Promise<boolean>((resolve) => {
    lines.forEach((l, i) => {
      const u = webUtterance(l.text, l.lang, baseRate * (l.rate ?? 1));
      u.onstart = () => {
        if (token === readingToken) onLine(i);
      };
      if (i === lines.length - 1) u.onend = () => resolve(token === readingToken);
      u.onerror = () => resolve(false);
      window.speechSynthesis.speak(u);
    });
  });
}
