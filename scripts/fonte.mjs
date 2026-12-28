// Baixa a Satoshi da Fontshare (fonte oficial) na instalação. A licença dela não prevê redistribuir o arquivo, então ele não vai para o repositório.
import fs from 'node:fs';
const out = 'src/fontes/satoshi.woff2';
if (!fs.existsSync(out)) {
  const css = await (await fetch('https://api.fontshare.com/v2/css?f[]=satoshi@1&display=swap')).text();
  const url = css.match(/url\('(\/\/[^']+\.woff2)'\)/)?.[1];
  if (!url) throw new Error('Não encontrei a Satoshi na Fontshare. Baixe em fontshare.com e salve em ' + out);
  fs.mkdirSync('src/fontes', { recursive: true });
  fs.writeFileSync(out, Buffer.from(await (await fetch('https:' + url)).arrayBuffer()));
}
