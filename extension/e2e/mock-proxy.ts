import { createServer } from 'node:http';
import { handle } from '../../proxy/src/index.ts';
const calls: string[] = [];
const fake = async ({ prompt }: { prompt: string }) => {
  calls.push(prompt);
  if (prompt.includes('Translate')) return '[KO] ' + (prompt.match(/<text>(.*)<\/text>/)?.[1] ?? '');
  const q = prompt.match(/<field>(.*)<\/field>/)?.[1];
  return `MOCK EXPLANATION for "${q}". Enter it exactly as it appears in your passport.`;
};
createServer(async (req, res) => {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  if (req.url === '/_calls') { res.end(JSON.stringify(calls)); return; }
  const r = new Request('http://localhost:8787' + req.url, {
    method: req.method, headers: req.headers as any,
    body: ['GET','HEAD','OPTIONS'].includes(req.method!) ? undefined : Buffer.concat(chunks),
  });
  const out = await handle(r, { GEMINI_API_KEY: 'test' }, { generate: fake as any, cache: null });
  res.writeHead(out.status, Object.fromEntries(out.headers));
  res.end(Buffer.from(await out.arrayBuffer()));
}).listen(8787, () => console.log('mock proxy on 8787'));
