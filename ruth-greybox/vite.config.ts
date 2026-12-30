import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// One self-contained index.html, so a build can be handed to a playtester and
// opened by double-click. Nothing is fetched at runtime.
export default defineConfig({
  base: './',
  plugins: [viteSingleFile()],
});
