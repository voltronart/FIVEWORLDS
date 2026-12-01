/**
 * performance-manager.js
 * Responsabilidade: decidir o "orçamento visual" do dispositivo.
 * Nesta etapa define apenas o tier de qualidade (pixel ratio e quantidade de
 * partículas). A adaptação dinâmica por FPS entra na Etapa 08.
 */

const QUALITY_PRESETS = {
  low: { tier: 'low', pixelRatioCap: 1, particleCount: 900, antialias: false },
  medium: { tier: 'medium', pixelRatioCap: 1.5, particleCount: 1800, antialias: true },
  high: { tier: 'high', pixelRatioCap: 2, particleCount: 3200, antialias: true },
};

export function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function getQuality() {
  const isTouch = window.matchMedia('(pointer: coarse)').matches;
  const cores = navigator.hardwareConcurrency || 4;
  const memoryGb = navigator.deviceMemory || 4; // indisponível em alguns navegadores

  let tier = 'high';
  if (memoryGb <= 2 || (isTouch && cores <= 4)) {
    tier = 'low';
  } else if (isTouch || cores <= 6) {
    tier = 'medium';
  }

  return { ...QUALITY_PRESETS[tier], isTouch };
}
