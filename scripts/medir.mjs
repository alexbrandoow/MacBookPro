// Peso e fluidez da versão final: node scripts/medir.mjs (com npm run preview ligado)
import { chromium } from 'playwright-core';
import fs from 'node:fs'; import zlib from 'node:zlib';
const url = 'http://localhost:4173/';
const gz = (f) => (/woff2|webp/.test(f) ? fs.statSync(f).size : zlib.gzipSync(fs.readFileSync(f)).length);
const rel = (u) => 'dist' + (new URL(u).pathname === '/' ? '/index.html' : new URL(u).pathname);
async function rodar(nome, q, { gpu = true, cpu = 1, mobile = false, esperar = 0 } = {}) {
  const b = await chromium.launch({ channel: 'msedge', args: gpu ? ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu'] });
  const c = await b.newContext(mobile ? { viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: 1366, height: 768 } });
  const p = await c.newPage(), reqs = [];
  p.on('request', (r) => r.url().startsWith(url) && reqs.push(r.url()));
  const cdp = await c.newCDPSession(p); if (cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
  await p.goto(url + q); await p.waitForSelector('html.pronto', { timeout: 40000 });
  const fcp = await p.evaluate(() => Math.round(performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? -1));
  await p.waitForTimeout(800 + esperar);
  const r = await p.evaluate(() => new Promise((done) => {
    const d = [], max = document.documentElement.scrollHeight - innerHeight, t0 = performance.now(); let last = t0;
    (function f(n) { d.push(Math.max(0, n - last)); last = n; const k = (n - t0) / 7000; scrollTo(0, k * max); k < 1 ? requestAnimationFrame(f) : done(d.slice(2)); })(t0);
  }));
  const wi = r.indexOf(Math.max(...r)); r.sort((a, b) => a - b); const avg = r.reduce((a, b) => a + b) / r.length;
  const code = [...new Set(reqs)].filter((u) => !/webp/.test(u)), img = [...new Set(reqs)].filter((u) => /webp/.test(u));
  const base = code.filter((u) => !/stage/.test(u)).reduce((a, u) => a + gz(rel(u)), 0), d3 = code.filter((u) => /stage/.test(u)).reduce((a, u) => a + gz(rel(u)), 0);
  console.log(`${nome}\n  nível final ${await p.evaluate(() => document.documentElement.dataset.nivel)} | ${Math.round(1000 / avg)} fps em média, 95% dos quadros até ${r[Math.floor(r.length * 0.95)].toFixed(0)} ms, pior ${r.at(-1).toFixed(0)} ms (quadro ${wi} de ${r.length}) | texto na tela em ${fcp} ms\n  base ${(base / 1024).toFixed(0)} KB, 3D ${(d3 / 1024).toFixed(0)} KB, imagens ${(img.reduce((a, u) => a + gz(rel(u)), 0) / 1048576).toFixed(1)} MB na visita inteira`);
  await b.close();
}
// um de cada vez, para uma medição não atrapalhar a outra
if (process.argv[2] !== 'forcado') await rodar('Detecção automática neste computador', '');
if (process.argv[2] !== 'forcado') await rodar('Celular, nível médio, processador 4x mais lento', '?nivel=medio', { cpu: 4, mobile: true });
if (process.argv[2] !== 'forcado') await rodar('Celular, nível leve, processador 6x mais lento', '?nivel=leve', { cpu: 6, mobile: true });
if (process.argv[2] !== 'forcado') await rodar('Sem placa de vídeo, detecção automática', '', { gpu: false });
if (process.argv[2] === 'forcado') await rodar('Sem placa de vídeo, 3D forçado (precisa cair sozinho)', '?nivel=medio', { gpu: false });
