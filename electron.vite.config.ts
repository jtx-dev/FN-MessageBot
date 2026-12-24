import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'electron-vite';

export default defineConfig({
  main: {
    // Everything is bundled, so the package ships without node_modules.
    build: { externalizeDeps: false },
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
