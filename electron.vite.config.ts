import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'electron-vite';

export default defineConfig({
  main: {
    // Everything is bundled, so the package ships without node_modules.
    build: {
      externalizeDeps: false,
      // Optional accelerators of discord.js: not installed, and it works without them.
      rolldownOptions: { external: ['zlib-sync', 'bufferutil', 'utf-8-validate'] },
    },
  },
  preload: {
    build: {
      externalizeDeps: false,
      // Sandboxed preloads only support CommonJS.
      rolldownOptions: { output: { format: 'cjs', entryFileNames: '[name].cjs' } },
    },
  },
  renderer: {
    plugins: [react(), tailwindcss()],
  },
});
