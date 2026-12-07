import { defineConfig } from 'vitest/config';

export default defineConfig({
  define: { __PROXY_URL__: JSON.stringify('https://proxy.test') },
  test: {
    environment: 'happy-dom',
    include: ['tests/**/*.test.ts'],
  },
});
