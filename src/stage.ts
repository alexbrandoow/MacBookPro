/** Palco 3D: lê o estado da partitura e desenha. Carregado só nos níveis alto e médio. */
import * as THREE from 'three';
import gsap from 'gsap';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { buildNotebook } from './notebook';
import { buildRoom } from './room';
import { D, S, W } from './score';
import { coverMaterial, displayMaterial, livePaper, RadialBlur, setDay, skyMaterial } from './shaders';
import type { Choice, View } from './types';

const rad = Math.PI / 180, clamp = THREE.MathUtils.clamp;

/** Estúdio refletido pelo metal: escuro com faixas de luz ou, nas cenas de fundo claro, branco. */
function studio(renderer: THREE.WebGLRenderer, light: boolean) {
  const sc = new THREE.Scene();
  const panel = (x: number, y: number, z: number, w: number, h: number, i: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    m.material.color.setScalar(i); m.position.set(x, y, z); m.lookAt(0, 0, 0); sc.add(m);
  };
  sc.background = light ? new THREE.Color(0.66, 0.66, 0.66) : new THREE.Color(0.018, 0.019, 0.022);
  if (light) { panel(0, -6, 0, 14, 14, 0.4); panel(-3, 4, -8, 9, 6, 1.5); panel(4, 5, 8, 9, 6, 1.4); }
  panel(0, 9, -2, 10, 3.2, 5);
  panel(-9, 3, 1, 1.1, 9, 9);
  panel(9, 2.5, -2, 1.1, 9, 7);
  panel(0, 2.2, -9, 12, 0.7, 8);
  panel(0, 0.2, 9, 11, 2.2, 1.5);
  const pm = new THREE.PMREMGenerator(renderer);
  const t = pm.fromScene(sc, 0.025).texture;
  pm.dispose();
  return t;
}

/** Monta o palco em etapas curtas, devolvendo a vez à tela entre elas: assim a contagem do preloader não trava. */
export async function createStage(canvas: HTMLCanvasElement, tier: 'alto' | 'medio', onTooSlow: () => void, onStep: (p: number) => void, capture = false): Promise<View> {
  const step = (p: number) => { onStep(p); return new Promise<void>((r) => (capture ? r() : setTimeout(r, 24))); };
  const high = () => level === 'alto';
  let level = tier;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: tier === 'medio', powerPreference: 'high-performance', preserveDrawingBuffer: capture });
  renderer.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene();
  const bg = new THREE.Color(0, 0, 0);
  scene.background = bg;
  await step(0.05);
  const envDark = studio(renderer, false); await step(0.2);
  const envLight = studio(renderer, true); await step(0.3);
  scene.environment = envDark;
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);

  const paper = tier === 'alto' ? livePaper(renderer, 960, 630) : livePaper(renderer, 512, 336);
  paper.render(0);
  const dispMat = displayMaterial(paper.texture);
  await step(0.4);
  const mac = buildNotebook(dispMat, tier === 'medio');
  scene.add(mac.root); await step(0.55);

  const key = new THREE.DirectionalLight(0xffffff, 0); scene.add(key);
  const glow = new THREE.PointLight(0xe9eef8, 0, 3.2, 2); glow.position.set(0.15, 0.62, -0.35); scene.add(glow);

  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const cx = cv.getContext('2d')!, gr = cx.createRadialGradient(64, 64, 8, 64, 64, 64);
  gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.45, 'rgba(0,0,0,.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  cx.fillStyle = gr; cx.fillRect(0, 0, 128, 128);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(4.7, 3.7).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false }));
  shadow.position.y = -0.125; mac.root.add(shadow);

  const sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), skyMaterial());
  sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);

  // a sombra de verdade, do sol pela janela, só existe no nível alto; no médio ficam as de contato
  if (tier === 'alto') {
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
    key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 5; key.shadow.bias = -0.0015; key.shadow.normalBias = 0.02;
    Object.assign(key.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: -14, far: 16 });
    mac.root.traverse((o) => { if ((o as THREE.Mesh).isMesh && o !== shadow) o.castShadow = true; });
  }
  const room = buildRoom(envDark, tier === 'alto'); scene.add(room.root, room.light);
  const fill = new THREE.HemisphereLight(0xffffff, 0x2a1c12, 0); scene.add(fill);
  const far = new THREE.Vector3(), moonlight = new THREE.Color(0.45, 0.58, 1);

  const cover = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), coverMaterial());
  cover.frustumCulled = false; cover.renderOrder = 10; scene.add(cover);

  let composer: EffectComposer | null = null, bloom: UnrealBloomPass, radial: ShaderPass;
  if (tier === 'alto') {
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    composer = new EffectComposer(renderer, rt);
    composer.addPass(new RenderPass(scene, camera));
    bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.5, 0.55, 0.72);
    composer.addPass(bloom);
    radial = new ShaderPass(RadialBlur); composer.addPass(radial);
    composer.addPass(new OutputPass());
  }

  let w = 1, h = 1, dpr = 1, dirty = true, time = 0, rest = 0;
  const maxDpr = () => (high() ? 1.75 : 1);
  const resize = () => {
    w = canvas.clientWidth || innerWidth; h = canvas.clientHeight || innerHeight;
    renderer.setPixelRatio(dpr); renderer.setSize(w, h, false);
    if (composer) { composer.setPixelRatio(dpr); composer.setSize(w, h); }
    dirty = true;
  };
  dpr = Math.min(devicePixelRatio || 1, maxDpr());
  resize();

  const user = { lit: 20, rate: 1, size: 0, finish: 0, touch: 0, spin: 0, vel: 0, dragging: false };
  const touchUv = new THREE.Vector2(0.5, 0.5);
  const dir = new THREE.Vector3(), target = new THREE.Vector3();

  /* Contorno do notebook na posição da cena, projetado na tela: [centro x, centro y, meia largura, meia altura] */
  const v3 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  function outline() {
    let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
    const c = Math.cos(S.lid * rad), s = Math.sin(S.lid * rad), e = S.explode;
    const add = (x: number, y: number, z: number) => {
      v3.set(x, y, z).applyAxisAngle(UP, S.ry * rad).project(camera);
      x0 = Math.min(x0, v3.x); x1 = Math.max(x1, v3.x); y0 = Math.min(y0, v3.y); y1 = Math.max(y1, v3.y);
    };
    for (const x of [-W / 2, W / 2]) {
      for (const z of [-D / 2, D / 2]) { add(x, -0.105 - 0.5 * e, z); add(x, 0.72 * e, z); }
      for (const z of [0, D]) for (const y of [0, 0.048]) add(x, y * c + z * s + 1.25 * e, -y * s + z * c - D / 2);
    }
    return [(x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2];
  }
  const place = (dist: number) => {
    camera.position.copy(target).addScaledVector(dir, dist); camera.lookAt(target); camera.updateMatrixWorld();
  };

  function apply() {
    const aspect = w / h, portrait = aspect < 1;
    let dist = Math.exp(S.ld + S.fit * Math.log(Math.max(1, 1.22 / aspect)));
    const az = S.az * rad, el = S.el * rad;
    dir.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    target.set(S.tx, S.ty, S.tz);
    camera.aspect = aspect;
    let sx = portrait ? 0 : S.sx, sy = portrait ? S.sp : S.sy;
    if (S.frame > 0) {
      camera.near = 0.1; camera.far = 60; camera.updateProjectionMatrix();
      const k = capture ? 0.9 : 1, gw = (portrait ? S.gwp : S.gw) * k, gh = (portrait ? 0.5 : S.gh) * k;
      let d = 8, o: number[] = [0, 0, 1, 1];
      for (let i = 0; i < 4; i++) { place(d); o = outline(); if (i < 3) d *= Math.max(o[2] / gw, o[3] / gh); }
      dist = Math.exp(Math.log(dist) * (1 - S.frame) + Math.log(d) * S.frame);
      place(dist); o = outline();
      sx += ((portrait ? 0 : S.cx) - o[0] - sx) * S.frame;
      sy += ((portrait ? S.cyp : S.cy) - o[1] - sy) * S.frame;
    }
    place(dist);
    camera.near = clamp(dist * 0.12, 0.0004, 0.2); camera.far = dist < 0.4 ? 8 : 40;
    camera.updateProjectionMatrix();
    camera.projectionMatrix.elements[8] = -sx;
    camera.projectionMatrix.elements[9] = -sy;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();

    const ign = Math.max(S.ignite, S.lid > 100 && S.explode === 0 ? user.touch : 0);
    if (S.drag === 0) user.spin = user.vel = 0; // cada cena de giro começa do seu próprio ângulo
    mac.lid.rotation.x = -S.lid * rad;
    mac.setExplode(S.explode);
    mac.setFinish(user.finish, S.r > 0.8);
    mac.root.rotation.y = S.ry * rad + (S.drag === 1 ? user.spin : (user.spin - Math.PI * 2 * Math.round(user.spin / (Math.PI * 2))) * S.drag);
    const k = 1 + user.size * (3.555 / 3.108 - 1) * S.big;
    mac.root.scale.set(k, 1 + user.size * (1.6 / 1.5 - 1) * S.big, k);
    const du = dispMat.uniforms;
    du.uIgnite.value = ign; du.uTouch.value.copy(touchUv);
    mac.display.visible = S.lid > 0.5;
    if (mac.display.visible && ign > 0) paper.render(time);
    glow.intensity = ign * 0.85 * Math.min(1, S.lid / 60) * (S.explode > 0 ? 0 : 1);

    if (S.explode > 0) {
      mac.trace.uniforms.uTime.value = high() ? time : S.az * -0.06;
      mac.trace.uniforms.uFlow.value = S.flow; mac.trace.uniforms.uRate.value = user.rate;
      mac.setCores(user.lit, S.flow);
      for (const f of mac.fans) f.rotation.y = time * 1.2;
    }
    const bright = S.r > 0.8;
    scene.environment = bright ? envLight : envDark;
    scene.environmentIntensity = bright ? 0.8 : S.env;
    key.intensity = S.key * 3.2; key.color.setRGB(S.lr, S.lg, S.lb);
    const su = sky.material.uniforms;
    sky.visible = room.root.visible = S.sky > 0.001 && S.r < 0.8;
    if (sky.visible) {
      // a janela é a luz da sala: o sol entra por trás do notebook e o céu preenche o resto
      const hz = far.set(0, camera.position.y - 7, -90).project(camera).y;
      const sun = setDay(su, S.day, hz), night = su.uNight.value;
      su.uFade.value = S.sky; su.uAspect.value = aspect; su.uHz.value = hz; su.uPan.value = -S.az * 0.065;
      key.position.set(sun.x * 5, 1.2 + Math.max(sun.y, 0) * 3.4, -4);
      key.color.copy(su.uSunCol.value).lerp(moonlight, night);
      fill.color.copy(su.uMid.value).lerp(su.uLow.value, 0.5); fill.intensity = (2.2 - 1.2 * night) * S.sky;
      key.intensity *= 0.55;
      if (renderer.shadowMap.enabled) renderer.shadowMap.needsUpdate = true;
      room.set(S.sky, THREE.MathUtils.smoothstep(S.day, 0.78, 0.86));
    } else { fill.intensity = room.light.intensity = 0; key.position.set(-3, 5, S.r > 0.8 ? 4 : 1.5); }
    bg.setRGB(S.r * S.r, S.g * S.g, S.b * S.b); if (S.r > 0.8) bg.setRGB(S.r, S.g, S.b);
    (shadow.material as THREE.MeshBasicMaterial).opacity = S.shadow; shadow.visible = S.shadow > 0.01;

    const cu = (cover.material as THREE.ShaderMaterial).uniforms;
    cover.visible = S.cov > 0.001; cu.uCov.value = S.cov; cu.uL.value = S.covL; cu.uDir.value = S.covD; cu.uAspect.value = aspect;
    if (composer) {
      bloom.strength = S.bloom; bloom.enabled = S.bloom > 0.01;
      radial.uniforms.uAmt.value = S.blur * 0.11; radial.enabled = S.blur > 0.01;
    }
  }
  const draw = () => { apply(); if (composer) composer.render(); else renderer.render(scene, camera); };

  /* Se o aparelho engasga: menos resolução, depois nível médio, depois nível leve. */
  let slow = 0, seen = 0, sum = 0, last = 0, strikes = 0, over = false;
  function watch(now: number) {
    const dt = now - last; last = now;
    if (over || dt > 1000 || dt <= 0 || dt === now) return;
    seen++; sum += dt; if (dt > 24) slow++;
    if (seen < 45 && (sum < 1500 || seen < 6)) return;
    const mean = sum / seen, bad = slow / seen > 0.45;
    seen = slow = sum = 0;
    if (!bad) { strikes = Math.max(0, strikes - 0.25); return; }
    // abaixo de uns 15 quadros por segundo não há ajuste que resolva: vai direto para as imagens
    if (mean > 65 && ++strikes >= 2) { over = true; onTooSlow(); return; }
    if (mean > 65) return;
    strikes++;
    if (dpr > 0.8 && strikes < 3) { dpr = Math.max(0.75, dpr * 0.75); resize(); }
    else if (high()) { level = 'medio'; composer?.dispose(); composer = null; dpr = Math.min(1, devicePixelRatio); strikes = 0; resize(); }
    else if (strikes >= 3) { over = true; onTooSlow(); }
  }

  const tick = (_: number, delta: number) => {
    if (document.hidden) return;
    if (Math.abs(user.vel) > 0.0002 && !user.dragging) { user.spin += user.vel; user.vel *= 0.94; dirty = true; }
    const alive = S.env > 0.02 && S.cov < 1;
    let still = false;
    if (high()) { if (alive) { time += Math.min(delta, 50) / 1000; dirty = true; } }
    else if (alive && S.lid > 20 && (S.ignite > 0 || user.touch > 0)) {
      // no nível médio só a tela se mexe, a 30 quadros por segundo, para poupar bateria
      rest += Math.min(delta, 50);
      if (rest > 32) { time += rest / 1000; rest = 0; still = !dirty; dirty = true; }
    }
    if (!dirty) { last = 0; return; }
    dirty = false; draw();
    if (still) last = 0; else if (!capture) watch(performance.now());
  };
  // aquecimento: desenha uma vez tudo o que aparece mais adiante, para não engasgar no meio do scroll
  const keep = { ...S };
  Object.assign(S, { explode: 1, lid: 60, r: 0.1, cov: 0.5, shadow: 0.5, blur: 0.5, env: 1, key: 1, flow: 1, fit: 1, ld: 2, ignite: 0.5, sky: 0.5, day: 0.9 });
  // os shaders compilam fora da linha principal onde o navegador permite
  const warm = { ...S }; Object.assign(S, keep);
  renderer.setRenderTarget(composer ? composer.renderTarget1 : null);
  const compiled = renderer.compileAsync(scene, camera);
  renderer.setRenderTarget(null);
  await Promise.race([compiled, new Promise((r) => setTimeout(r, 5000))]); await step(0.8);
  Object.assign(S, warm); draw(); Object.assign(S, keep); await step(0.95);
  resize(); draw();
  gsap.ticker.add(tick);

  const ray = new THREE.Raycaster(), nd = new THREE.Vector2();
  const uvAt = (x: number, y: number) => {
    nd.set((x / w) * 2 - 1, 1 - (y / h) * 2); ray.setFromCamera(nd, camera);
    return ray.intersectObject(mac.display)[0]?.uv ?? null;
  };
  const anim = (v: Partial<typeof user>, d: number) => gsap.to(user, { ...v, duration: d, ease: 'power2.out', onUpdate: () => { dirty = true; } });

  return {
    invalidate: () => { dirty = true; },
    resize,
    touch(x, y) {
      const uv = uvAt(x, y); if (uv) touchUv.copy(uv);
      gsap.to(user, { touch: 1, duration: 1.7, ease: 'power1.in', onUpdate: () => { dirty = true; } });
    },
    reset() { gsap.killTweensOf(user, 'touch'); user.touch = 0; touchUv.set(0.5, 0.5); dirty = true; },
    choose(c: Choice) {
      if (c.chip) anim({ lit: c.chip === 'max' ? 40 : 20, rate: c.chip === 'max' ? 2 : 1 }, 0.9);
      if (c.size) anim({ size: c.size === '16' ? 1 : 0 }, 0.7);
      if (c.finish) anim({ finish: c.finish === 'prata' ? 1 : 0 }, 0.6);
    },
    drag(dx, phase) {
      user.dragging = phase !== 'end';
      if (phase === 'move') { user.vel = dx * 0.008; user.spin += user.vel; dirty = true; }
    },
    snap(t = 0) { time = t; draw(); },
    destroy() {
      gsap.ticker.remove(tick); composer?.dispose(); paper.dispose();
      scene.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => x?.dispose()); });
      renderer.dispose(); renderer.forceContextLoss();
    },
  };
}
