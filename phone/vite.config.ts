import { svelte } from "@sveltejs/vite-plugin-svelte";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";
import { defineConfig, type HttpProxy } from "vite";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));
/** In a browser the app asks this Command Center. A phone goes there itself. */
const target = process.env.COMMAND_CENTER ?? "http://127.0.0.1:5180";
const proxy = {
  "/api": {
    target,
    changeOrigin: false,
    // A phone doesn't say this, and Command Center gives no page a key to stay signed in.
    configure: (server: HttpProxy.Server) =>
      void server.on("proxyReq", (request) => request.removeHeader("sec-fetch-site")),
  },
};

export default defineConfig({
  root: at("."),
  plugins: [svelte({ configFile: false }), tailwindcss()],
  resolve: {
    alias: { $lib: at("../src/lib"), $components: at("../src/components") },
  },
  // iPhones from iOS 16.4, and Android phones that update their web view.
  build: { target: ["es2022", "safari16.4", "chrome111"], outDir: at("dist"), emptyOutDir: true },
  server: { port: 5184, strictPort: true, proxy, fs: { allow: [at("..")] } },
  preview: { port: 5184, strictPort: true, proxy },
});
