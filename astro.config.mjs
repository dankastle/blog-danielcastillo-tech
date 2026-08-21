import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

// Nota: site se usa para generar URLs absolutas correctas (RSS, sitemap, canonical)
export default defineConfig({
  site: 'https://blog.danielcastillo.tech',
  integrations: [sitemap()],
});
