import { defineConfig } from 'vite';
import pwa from './pwa-plugin.js';

// Relative base: works under https://<user>.github.io/<repo>/ and on a custom domain.
export default defineConfig({ plugins: [pwa()], base: './' });
