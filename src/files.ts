import { Directory, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import { isNative } from "./speech";

/**
 * Salva um arquivo gerado pelo app.
 *  - Navegador: download normal.
 *  - APK: grava no cache do app e abre o "Compartilhar" do Android (salvar no Drive, mandar no WhatsApp, abrir no leitor de PDF...).
 */
export async function saveFile(filename: string, bytes: Uint8Array, mime: string): Promise<void> {
  if (isNative) {
    const { uri } = await Filesystem.writeFile({ path: filename, data: toBase64(bytes), directory: Directory.Cache });
    await Share.share({ title: filename, url: uri, dialogTitle: "Salvar ou compartilhar o PDF" });
    return;
  }
  const blob = new Blob([bytes.slice().buffer as ArrayBuffer], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function toBase64(bytes: Uint8Array): string {
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return btoa(bin);
}
