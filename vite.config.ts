import tailwindcss from "@tailwindcss/vite";
import { sveltekit } from "@sveltejs/kit/vite";
import { defineConfig, type PreviewServer, type ViteDevServer } from "vite";

import path from "path";
import { SocketServer } from "./src/lib/server/cache/websocket";
import { checkSettings } from "./src/lib/server/settings";

const runServer = async (server: ViteDevServer | PreviewServer) => {
  if (!server.httpServer) {
    return;
  }
  checkSettings();

  if (globalThis.socketServer) {
    await globalThis.socketServer.disconnect();
  }

  globalThis.ServerInstance = server; // Store the server globally
  try {
    globalThis.socketServer = await SocketServer.applyServer(
      globalThis.ServerInstance,
    );
  } catch (e) {
    console.error("Failed to allocate socket server", e);
  }
};

const webSocketServer = {
  name: "webSocketServer",
  configureServer(server: ViteDevServer) {
    return runServer(server);
  },
  configurePreviewServer(server: PreviewServer) {
    return runServer(server);
  },
};

export default defineConfig({
  plugins: [
    sveltekit(),
    webSocketServer,
    tailwindcss(),
  ],
  define: {
    __PROD__: process.env.NODE_ENV === "production",
  },
  build: {
    rollupOptions: {
      external: ["@mapbox/node-pre-gyp", "aws-sdk", "mock-aws-s3", "nock"],
    },
  },
  optimizeDeps: {
    exclude: ["@mapbox/node-pre-gyp", "aws-sdk", "mock-aws-s3", "nock"],
  },
  ssr: {
    external: ["@mapbox/node-pre-gyp", "aws-sdk", "mock-aws-s3", "nock"],
  },
  resolve: {
    alias: {
      $lib: path.resolve(__dirname, "./src/lib"), // Map $lib to the correct folder
      $components: path.resolve(__dirname, "./src/components"),
      $layouts: path.resolve(__dirname, "./src/layouts"),
      $emails: path.resolve(__dirname, "./src/emails"),
    },
  },
  server: {
    allowedHosts: true,
  },
  preview: {
    allowedHosts: true,
  },
});
