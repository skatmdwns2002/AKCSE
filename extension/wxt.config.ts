import { defineConfig } from 'wxt';

const proxyUrl = process.env.WXT_PROXY_URL ?? 'https://visable-proxy.example.workers.dev';
const proxyOrigin = new URL(proxyUrl).origin;

export default defineConfig({
  srcDir: '.',
  manifest: {
    name: 'Visable – Canadian Study Permit Assistant',
    short_name: 'Visable',
    description:
      'Plain-language explanations, translation and autofill for IRCC study permit forms. Not immigration advice.',
    permissions: ['storage'],
    host_permissions: [`${proxyOrigin}/*`, 'https://generativelanguage.googleapis.com/*'],
    action: { default_title: 'Visable' },
  },
  vite: () => ({
    define: {
      __PROXY_URL__: JSON.stringify(proxyUrl),
    },
  }),
});
