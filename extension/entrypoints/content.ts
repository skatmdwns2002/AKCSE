import { VisableApp } from '../lib/app';
import { IRCC_MATCHES } from '../lib/matches';

export default defineContentScript({
  matches: IRCC_MATCHES,
  runAt: 'document_idle',
  async main(ctx) {
    const app = new VisableApp();
    await app.start();
    ctx.onInvalidated(() => app.stop());
  },
});
