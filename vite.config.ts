import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// base "./" faz o build funcionar tanto em hospedagem web quanto dentro do APK (Capacitor)
export default defineConfig({
  base: "./",
  plugins: [react()],
});
