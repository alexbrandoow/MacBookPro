# Nuvo: a tela está apagada

Site de um notebook fictício com tela OLED sensível ao toque, contado em nove cenas contínuas conduzidas pelo scroll. O desenho é inspirado no MacBook Pro, sem vínculo com a Apple. Nome, preços e especificações são ilustrativos.

## Rodar

```
npm install
npm run dev
```

`npm run build` gera a versão final em `dist/`.

## Como está organizado

- `index.html`: todos os textos
- `src/score.ts`: a linha do tempo (câmera, luz e transições de cada cena)
- `src/notebook.ts`: o modelo 3D, feito em código
- `src/shaders.ts`: o papel de parede em movimento, os pixels, o céu e as transições
- `src/room.ts`: o escritório da cena da bateria
- `src/stage.ts`: o palco 3D (níveis alto e médio)
- `src/frames.ts`: a versão em imagens, sem 3D (nível leve)
- `src/tier.ts`: a escolha do nível conforme o aparelho

Para ver um nível específico, use `?nivel=alto`, `?nivel=medio` ou `?nivel=leve` no endereço.

Se mudar cena, câmera ou modelo, gere de novo as imagens do nível leve: `npm run quadros`, com o `npm run dev` ligado na porta 5173 e o Microsoft Edge instalado.

Os preços ilustrativos ficam em `src/main.ts` (`PRICES`).

## Publicar

Cada envio para `main` publica o site no GitHub Pages (`.github/workflows/publicar.yml`). Na primeira vez, ative em Settings > Pages > Source: GitHub Actions.
