/**
 * Micro-animações elásticas ("juice", issue #95): o "pop" curto ao
 * colocar/evoluir personagem, ganhar réis ou tomar dano que faz o jogo
 * parecer vivo e fluido. Funções puras, respeitando reduced-motion
 * quem chama.
 */

/** Ease-out elástico clássico: passa do alvo e assenta. t em 0..1. */
export function elasticOut(t) {
  const x = Math.min(1, Math.max(0, t));
  if (x === 0 || x === 1) return x;
  return Math.pow(2, -10 * x) * Math.sin((x * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1;
}

/** Ease-out cúbico suave. */
export function easeOutCubic(t) {
  const x = Math.min(1, Math.max(0, t));
  return 1 - Math.pow(1 - x, 3);
}

/**
 * Escala de "pop": nasce menor, estoura um pouco acima de 1 e assenta.
 * age/duration em segundos; strength = quanto estoura (0.18 = +18%).
 */
export function popScale(age, duration = 0.32, strength = 0.18) {
  if (duration <= 0 || age >= duration) return 1;
  const t = Math.max(0, age / duration);
  return 1 - strength + strength * elasticOut(t) + strength * Math.sin(t * Math.PI) * 0.6;
}

/** Verdadeiro se o sistema pede menos movimento. */
export function prefersReducedMotion() {
  return (
    typeof window !== 'undefined' &&
    (document.documentElement?.classList?.contains('reduce-motion') ||
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches))
  );
}
