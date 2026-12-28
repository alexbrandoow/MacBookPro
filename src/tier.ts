/** Escolhe o nível de partida. Na dúvida, começa abaixo: subir não vale um travamento. */
export type Tier = 'alto' | 'medio' | 'leve';

export function detectTier(): Tier {
  const forced = new URLSearchParams(location.search).get('nivel');
  if (forced === 'alto' || forced === 'medio' || forced === 'leve') return forced;
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean; effectiveType?: string } };
  const mem = nav.deviceMemory ?? 8, cores = nav.hardwareConcurrency || 4;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return 'leve';
  if (nav.connection?.saveData || /2g|3g/.test(nav.connection?.effectiveType ?? '')) return 'leve';
  if (mem <= 2 || cores <= 2) return 'leve';

  // failIfMajorPerformanceCaveat recusa placas de vídeo emuladas por software
  const gl = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true });
  if (!gl) return 'leve';
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  if (/swiftshader|llvmpipe|basic render|mali-[4t]|adreno \(tm\) [2-5]\d\d|powervr (sgx|rogue ge)|videocore/i.test(gpu)) return 'leve';
  const phone = matchMedia('(pointer: coarse)').matches;
  if (phone || mem <= 4 || cores <= 4 || /intel.*(hd|uhd) graphics|mali|adreno|powervr/i.test(gpu)) return 'medio';
  return 'alto';
}
