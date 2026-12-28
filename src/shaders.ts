import * as THREE from 'three';
import { GRID, HOLE } from './score';

const OUT = /* glsl */ `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>`;
const UV_VERT = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;
const HASH = /* glsl */ `float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }`;

/**
 * Papel de parede: uma fita de fios de luz que torce e corre devagar sobre o preto.
 * É desenhado em uma textura pequena, para custar pouco mesmo quando se mexe o tempo todo.
 */
export function livePaper(renderer: THREE.WebGLRenderer, w: number, h: number) {
  const half = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
  const rt = new THREE.WebGLRenderTarget(w, h, { type: half ? THREE.HalfFloatType : THREE.UnsignedByteType, depthBuffer: false });
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
    fragmentShader: /* glsl */ `
      precision highp float; varying vec2 vUv; uniform float uTime;
      void main(){
        float x = vUv.x * 1.52, t = uTime, v = 0.;
        // a fita: um eixo que ondula e uma torção que abre e fecha os fios
        float axis = .5 + .15 * sin(x * 2.1 + t * .32) + .06 * sin(x * 4.3 - t * .23 + 1.);
        float turn = x * 2.6 - t * .38;
        for (int i = 0; i < 18; i++) {
          float k = float(i) / 17. - .5;
          float a = turn + k * 2.3;
          float y = axis + .30 * sin(a) * (.55 + .45 * sin(x * 1.5 + t * .21)) + k * .16;
          float depth = .5 + .5 * cos(a);
          float slope = .30 * cos(a) * 2.6 + .3 * cos(x * 2.1 + t * .32);
          float d = abs(vUv.y - y) / sqrt(1. + slope * slope * .6);
          // um brilho percorre os fios
          float run = .4 + .6 * pow(.5 + .5 * sin(x * 2.3 - t * .7 + k * 3.), 2.);
          float w = mix(150., 330., depth);
          v += (.12 + .88 * depth * depth) * run * (.62 * exp(-d * w) + .055 * exp(-d * 24.));
        }
        v = 1. - exp(-v * 1.5);
        vec3 col = mix(vec3(.80, .89, 1.), vec3(1., .99, .975), smoothstep(.15, .85, v)) * v;
        gl_FragColor = vec4(sqrt(max(col, 0.)), 1.);
      }`,
    depthTest: false,
  });
  const scene = new THREE.Scene(), cam = new THREE.Camera();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false; scene.add(quad);
  let drawn = NaN;
  return {
    texture: rt.texture,
    render(t: number) {
      if (t === drawn) return;
      drawn = t; mat.uniforms.uTime.value = t;
      const tone = renderer.toneMapping, prev = renderer.getRenderTarget();
      renderer.toneMapping = THREE.NoToneMapping;
      renderer.setRenderTarget(rt); renderer.render(scene, cam);
      renderer.setRenderTarget(prev); renderer.toneMapping = tone;
    },
    dispose() { rt.dispose(); mat.dispose(); quad.geometry.dispose(); },
  };
}

/** Tela OLED: acende pixel a pixel a partir do toque e, de perto, mostra os subpixels. */
export function displayMaterial(map: THREE.Texture) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: map }, uTouch: { value: new THREE.Vector2(0.5, 0.5) }, uIgnite: { value: 0 },
      uGrid: { value: new THREE.Vector2(...GRID) }, uHole: { value: new THREE.Vector2(...HOLE) },
    },
    vertexShader: UV_VERT,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform sampler2D uMap; uniform vec2 uTouch, uGrid, uHole; uniform float uIgnite;
      varying vec2 vUv; ${HASH}
      const vec2 SIZE = vec2(3.024, 1.986);
      float box(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.)) - r; }
      vec3 paper(vec2 uv){
        vec3 c = texture2D(uMap, uv).rgb; return max(c * c + (hash(uv * 913.) - .5) * .004, 0.);
      }
      void main(){
        vec2 p = (vUv - .5) * SIZE;
        if (box(p, SIZE * .5, .075) > 0.) discard;
        vec2 g = vUv * uGrid, id = floor(g), f = fract(g), cuv = (id + .5) / uGrid;
        float px = 1. / max(fwidth(g.x), 1e-6);
        float near = smoothstep(9., 24., px);
        vec3 col = paper(vUv);
        if (near > 0.) {
          // de perto: três pontos de luz por pixel
          vec3 lit = pow(paper(cuv), vec3(.6)) * 1.1 + .05;
          float close = smoothstep(50., 110., px);
          vec2 q = id - uHole;
          lit = mix(lit, mix(vec3(dot(lit, vec3(.33))), lit, .75) * vec3(1.05, .72, 1.25), close);
          lit += close * .22 * exp(-.05 * dot(q, q)) * (.3 + .7 * hash(id));
          lit *= 1. - close * (1. - step(.5, length(q)) * step(.07, hash(id + 7.)));
          float aa = 1.5 / px;
          vec3 e = vec3(length(f - vec2(.29, .69)) - .15, length(f - vec2(.71, .69)) - .135, box(f - vec2(.5, .27), vec2(.27, .125), .125));
          // cada emissor tem miolo claro, borda macia e um halo que vaza para o preto
          vec3 dots = smoothstep(vec3(aa), vec3(-aa), e) * (.42 + .95 * smoothstep(vec3(0.), vec3(-.14), e)) + close * .2 * exp(-max(e, 0.) * 13.) * smoothstep(.5, .3, max(abs(f.x - .5), abs(f.y - .5)));
          float hot = smoothstep(-.05, -.15, min(e.x, min(e.y, e.z))) * close;
          lit = mix(lit, lit * (.35 + 1.1 * hash(id + 3.)), close);
          col = mix(col, lit * dots * 1.5 + hot * .3 * lit, near);
        }
        // ignição em blocos que nascem no ponto tocado
        vec2 bg = vec2(84., 55.), bid = floor(vUv * bg), bf = fract(vUv * bg) - .5;
        vec2 bc = ((bid + .5) / bg - uTouch) * SIZE;
        float n = hash(bid);
        float front = uIgnite * 3.6 - length(bc) - n * .55;
        float grow = smoothstep(0., .3, front);
        float dotR = smoothstep(.02, -.04, length(bf) - grow * .75);
        float on = uIgnite >= 1. ? 1. : max(dotR * step(.0001, grow), smoothstep(.3, .45, front));
        col *= on;
        float edge = on * smoothstep(.55, .0, front) * step(uIgnite, .999) * step(.001, uIgnite);
        col += edge * .7;
        // câmera
        col *= smoothstep(-.002, .002, box(p - vec2(0., SIZE.y * .5 - .062), vec2(.115, .034), .034));
        gl_FragColor = vec4(col, 1.); ${OUT}
      }`,
  });
}

/** Trilhas com pulsos de luz que correm até o chip. */
export function traceMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uFlow: { value: 0 }, uRate: { value: 1 } },
    vertexShader: `attribute float aT, aSeed; varying float vT, vS; void main(){ vT = aT; vS = aSeed; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: /* glsl */ `
      precision highp float; uniform float uTime, uFlow, uRate; varying float vT, vS;
      void main(){
        float k = fract(vT * 1.5 * uRate + uTime * (.22 + .2 * vS) * uRate + vS * 7.);
        float pulse = smoothstep(.55, 0., k) * smoothstep(0., .02, k);
        vec3 tint = vec3(.62, .72, .9);
        vec3 c = mix(tint, vec3(1.), .25 + .5 * pow(pulse, 3.)) * pulse * 1.15;
        gl_FragColor = vec4(vec3(.05, .055, .06) + c * uFlow, 1.); ${OUT}
      }`,
    side: THREE.DoubleSide,
  });
}

/** Céu da cena da bateria: uma claridade suave que atravessa o fundo. */
export function skyMaterial() {
  const col = () => ({ value: new THREE.Color() });
  return new THREE.ShaderMaterial({
    uniforms: { uTop: col(), uMid: col(), uLow: col(), uSunCol: col(), uSun: { value: new THREE.Vector2() }, uNight: { value: 0 }, uFade: { value: 0 }, uDay: { value: 0 }, uHz: { value: 0 }, uPan: { value: 0 }, uAspect: { value: 1 } },
    vertexShader: `varying vec2 vP; void main(){ vP = position.xy; gl_Position = vec4(position.xy, 1., 1.); }`,
    fragmentShader: /* glsl */ `
      precision highp float; uniform vec3 uTop, uMid, uLow, uSunCol; uniform vec2 uSun; uniform float uNight, uFade, uDay, uHz, uPan, uAspect; varying vec2 vP; ${HASH}
      float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
        return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y); }
      vec3 air(float y){ return mix(mix(uLow, uMid, smoothstep(0., .38, y)), uTop, smoothstep(.25, 1.15, y)); }
      void main(){
        float up = vP.y - uHz;
        vec2 q = vec2(vP.x * uAspect, vP.y), s = vec2(uSun.x * uAspect, uSun.y);
        // céu
        vec3 c = air(max(up, 0.));
        float d = length(q - s);
        c += uSunCol * (.5 * exp(-d * 2.6) + .35 * exp(-d * 9.));
        // nuvens finas, esticadas perto do horizonte, acesas pelo sol
        vec2 cp = vec2((q.x + uPan) * 1.5 + uDay * 1.2, up * 7.);
        float n = noise(cp) * .55 + noise(cp * 2.3 + 7.) * .3 + noise(cp * 5.1 + 3.) * .15;
        float cl = smoothstep(.5, .82, n) * smoothstep(.02, .16, up) * smoothstep(1.05, .35, up);
        c = mix(c, uMid * .55 + uSunCol * (.28 + .5 * exp(-d * 1.6)), cl * .5 * (1. - uNight * .8));
        c += uSunCol * smoothstep(.088, .08, d) * 2.2;
        // noite: estrelas e uma lua fina
        if (uNight > 0.) {
          vec2 g = q * 26., id = floor(g), o = vec2(hash(id + 1.3), hash(id + 8.1)) * .7 + .15;
          float r = hash(id);
          c += uNight * step(.66, r) * smoothstep(.085, .0, length(fract(g) - o)) * pow(hash(id + 4.), 2.) * 1.5 * smoothstep(0., .4, up);
          vec2 m = q - vec2((uAspect > 1. ? .8 : .62) * uAspect, uAspect > 1. ? .56 : .69);
          float moon = smoothstep(.062, .058, length(m)) * smoothstep(.056, .062, length(m - vec2(-.026, .014)));
          c += uNight * (moon * vec3(.95, .96, 1.) + .05 * exp(-length(m) * 7.) * vec3(.6, .7, 1.));
        }
        // cidade: duas fileiras de prédios, a de trás perdida na névoa; as janelas acendem ao anoitecer
        float lights = smoothstep(.72, .92, uDay);
        for (int i = 0; i < 2; i++) {
          float k = float(i), z = uAspect > 1. ? 1. : .6, size = mix(17., 10., k) / z, x = (q.x + uPan * mix(.8, 1., k)) * size + k * 31.;
          float id = floor(x), fx = fract(x), r = hash(vec2(id, 3. + k));
          float top = (mix(.075, .0, k) + mix(.12, .15, k) * r * r + .035 * step(.7, hash(vec2(id, 9.))) * step(abs(fx - .5), .22)) * mix(1., z, .4);
          float in_ = smoothstep(.002, -.002, up - top) * mix(1., smoothstep(.0, .012, fx) * smoothstep(1., .988, fx), k);
          vec3 wall = mix(uLow * .62 + uMid * .16, uTop * .22 + uLow * .13, k) * (.86 + .28 * hash(vec2(id, 5.)));
          wall = mix(vec3(dot(wall, vec3(.3, .55, .15))), wall, .6);
          vec2 g = vec2(fx * mix(5., 7., k), up * mix(95., 62., k) / z), gi = floor(g), gf = fract(g);
          float pane = step(.22, gf.x) * step(gf.x, .78) * step(.25, gf.y) * step(gf.y, .75);
          float lit = step(.7, hash(gi + id * 17.3 + k * 5.));
          wall += pane * lit * lights * mix(vec3(.30, .20, .10), vec3(.85, .55, .26), k) * (.4 + .6 * hash(gi + id));
          wall += pane * (1. - lights) * uLow * .05;
          c = mix(c, wall, in_);
        }
        c *= uFade;
        c += (hash(gl_FragCoord.xy * .01) - .5) * .004;
        gl_FragColor = vec4(max(c, 0.), 1.); ${OUT}
      }`,
    depthTest: false, depthWrite: false,
  });
}

/** As cores do dia, do instante antes do sol nascer até a noite: alto do céu, meio, horizonte e luz do sol. */
const DAY = ([
  [0, '#060a1a', '#1a2140', '#4b3346', '#5a2a18'],
  [0.12, '#1b2f56', '#75566c', '#d98252', '#ff9a55'],
  [0.28, '#255a92', '#5486b0', '#a9ab9f', '#ffd9a0'],
  [0.45, '#1c5ca0', '#4283bb', '#84afcd', '#fff3dc'],
  [0.63, '#28568c', '#807f90', '#cf9a62', '#ffc173'],
  [0.76, '#1f2a54', '#7b4a63', '#dd7547', '#ff7a40'],
  [0.86, '#0d1530', '#2a2c4c', '#73485a', '#3a1c22'],
  [1, '#03050e', '#070c20', '#101935', '#000000'],
] as [number, ...string[]][]).map(([p, ...c]) => ({ p, c: c.map((h) => new THREE.Color(h)) }));

/** Aplica ao céu a hora do dia (0 a 1), com o horizonte na altura hz da tela, e devolve a posição do sol. */
export function setDay(u: ReturnType<typeof skyMaterial>['uniforms'], day: number, hz: number) {
  let i = 0; while (i < DAY.length - 2 && day > DAY[i + 1].p) i++;
  const a = DAY[i], b = DAY[i + 1], k = THREE.MathUtils.smoothstep(day, a.p, b.p);
  [u.uTop, u.uMid, u.uLow, u.uSunCol].forEach((x, n) => (x.value as THREE.Color).lerpColors(a.c[n], b.c[n], k));
  const arc = (day - 0.09) / 0.7;
  u.uSun.value.set(-0.82 + 1.64 * arc, hz - 0.02 + (0.86 - hz) * Math.sin(Math.PI * arc));
  u.uNight.value = THREE.MathUtils.smoothstep(day, 0.8, 0.96); u.uDay.value = day;
  return u.uSun.value as THREE.Vector2;
}

/** Cobertura de transição: pontos que crescem até fechar a tela, como pixels acendendo. */
export function coverMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uCov: { value: 0 }, uL: { value: 0 }, uDir: { value: 0 }, uAspect: { value: 1 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
    fragmentShader: /* glsl */ `
      precision highp float; uniform float uCov, uL, uDir, uAspect; varying vec2 vUv; ${HASH}
      void main(){
        float n = uAspect > 1. ? 46. : 24.;
        vec2 g = vUv * vec2(n, n / uAspect), id = floor(g), f = fract(g) - .5, c = id / vec2(n, n / uAspect);
        float w = uDir < .5 ? length((c - .5) * vec2(uAspect, 1.)) / length(vec2(uAspect, 1.) * .5)
                : uDir < 1.5 ? (c.x * .45 + (1. - c.y) * .55) : 1. - (c.x * .45 + (1. - c.y) * .55);
        float k = clamp(uCov * 1.75 - w * .6 - hash(id) * .15, 0., 1.);
        if (length(f) > k * .75 || k <= 0.) discard;
        gl_FragColor = vec4(mix(vec3(0.), vec3(.9, .905, .915), uL), 1.); ${OUT}
      }`,
    depthTest: false, depthWrite: false, transparent: true,
  });
}

/** Desfoque radial nas passagens rápidas de câmera. Só no nível alto. */
export const RadialBlur = {
  uniforms: { tDiffuse: { value: null }, uAmt: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
  fragmentShader: /* glsl */ `
    precision highp float; uniform sampler2D tDiffuse; uniform float uAmt; varying vec2 vUv;
    void main(){
      vec2 d = (vUv - .5) * uAmt; vec3 c = vec3(0.);
      for (int i = 0; i < 10; i++) c += texture2D(tDiffuse, vUv - d * float(i) * .1).rgb;
      gl_FragColor = vec4(c * .1, 1.);
    }`,
};
