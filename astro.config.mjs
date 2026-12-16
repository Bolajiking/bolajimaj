import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import { defineConfig } from 'astro/config';

import { getDeploymentConfig } from './config/deployment.mjs';

const deployment = getDeploymentConfig();

export default defineConfig({
  site: deployment.site,
  base: deployment.base,
  output: 'static',
  integrations: [mdx(), sitemap()],
  markdown: {
    shikiConfig: {
      theme: 'github-dark-default',
    },
  },
});
