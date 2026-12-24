import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  clearScreen: false,                 // keep Rust/Tauri errors visible in the terminal
  server: {
    port: 5173,
    strictPort: true,                 // Tauri expects exactly this port; fail instead of switching
    watch: { ignored: ["**/src-tauri/**"] },  // don't reload the web app when Rust files change
  },
});
