export type Choice = { chip?: 'pro' | 'max'; size?: '14' | '16'; finish?: 'preto' | 'prata' };
/** O que o palco 3D e a versão em imagens têm em comum. */
export interface View {
  invalidate(): void;
  resize(): void;
  touch(x: number, y: number): void;
  reset(): void;
  choose(c: Choice): void;
  drag(dx: number, phase: 'start' | 'move' | 'end'): void;
  snap(t?: number): void;
  destroy(): void;
}
