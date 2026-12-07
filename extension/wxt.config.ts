import { defineConfig } from 'wxt';

// No shared proxy by default: every user brings their own Gemini key, so the
// team's API usage is never at risk. Set WXT_PROXY_URL at build time only if
// you deploy proxy/ and want to pay for students' requests.
const proxyUrl = process.env.WXT_PROXY_URL?.trim() ?? '';
const proxyHosts = proxyUrl ? [`${new URL(proxyUrl).origin}/*`] : [];

export default defineConfig({
  srcDir: '.',
  manifest: {
    name: 'Visable – Canadian Study Permit Assistant',
    short_name: 'Visable',
    description:
      'Plain-language explanations, translation and autofill for IRCC study permit forms. Not immigration advice.',
    permissions: ['storage'],
    host_permissions: ['https://generativelanguage.googleapis.com/*', ...proxyHosts],
    action: { default_title: 'Visable' },
  },
  vite: () => ({
    define: {
      __PROXY_URL__: JSON.stringify(proxyUrl),
    },
  }),
});
