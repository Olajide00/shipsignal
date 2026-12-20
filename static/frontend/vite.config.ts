import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Custom UI is served by Forge from a nested path, so asset URLs must be
// relative (base: './') and the build output must stay at ./build, which
// the manifest's resource entry points at.
export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    outDir: 'build',
    sourcemap: false,
  },
});
