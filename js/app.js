/**
 * app.js
 * Responsabilidade: ponto de entrada. Liga os módulos e executa a abertura.
 * Não contém lógica de cena, áudio ou interface: apenas orquestra.
 */
import '@fontsource/cormorant-garamond/300.css';
import '@fontsource/cormorant-garamond/300-italic.css';
import gsap from 'gsap';

import { getQuality, prefersReducedMotion } from './core/performance-manager.js';
import { SceneManager } from './core/scene-manager.js';
import { TransitionManager, NavState } from './core/transition-manager.js';
import { Gateway } from './gateway/gateway.js';
import { PortalLabel } from './gateway/portal-label.js';
import { createWorld } from './worlds/index.js';
import { AudioEngine } from './audio/audio-engine.js';
import { AudioSimulator } from './audio/audio-simulator.js';

const canvas = document.getElementById('webgl');
const title = document.getElementById('title');
const tagline = document.getElementById('tagline');
const notice = document.getElementById('notice');
const veil = document.getElementById('veil');
const returnButton = document.getElementById('return-button');
const portalLabel = new PortalLabel(document.getElementById('portal-label'));

let noticeTimer = null;

function showNotice(message, duration = 0) {
  clearTimeout(noticeTimer);
  notice.textContent = message;
  notice.hidden = false;
  if (duration > 0) noticeTimer = setTimeout(hideNotice, duration);
}

function hideNotice() {
  clearTimeout(noticeTimer);
  notice.hidden = true;
}

function supportsWebGL2() {
  try {
    return Boolean(document.createElement('canvas').getContext('webgl2'));
  } catch {
    return false;
  }
}

/** Abertura: o universo emerge da escuridão e o título se revela. */
function playIntro(reducedMotion) {
  if (reducedMotion) {
    gsap.set([canvas, title, tagline], { opacity: 1 });
    return;
  }

  gsap
    .timeline({ defaults: { ease: 'power3.out' } })
    .fromTo(canvas, { opacity: 0 }, { opacity: 1, duration: 2.4, ease: 'power2.inOut' }, 0)
    .fromTo(
      title,
      { opacity: 0, scale: 1.08, filter: 'blur(14px)' },
      { opacity: 1, scale: 1, filter: 'blur(0px)', duration: 2.8 },
      0.7,
    )
    .fromTo(tagline, { opacity: 0, y: 8 }, { opacity: 0.75, y: 0, duration: 1.8 }, 2.0);
}

async function bootstrap() {
  if (!supportsWebGL2()) {
    gsap.set([title, tagline], { opacity: 1 });
    showNotice('Seu navegador não suporta WebGL 2. Tente atualizar ou usar outro navegador.');
    return;
  }

  const reducedMotion = prefersReducedMotion();
  const quality = getQuality();

  const sceneManager = new SceneManager({ canvas, quality, reducedMotion });
  const audio = new AudioEngine({ onNotice: (message) => showNotice(message, 6000) });
  let transitions;

  const createGateway = () =>
    new Gateway({
      onFocusChange: (world) => (world ? portalLabel.show(world) : portalLabel.hide()),
      onSelect: (world, index) => {
        if (!world) return;
        // A música começa AQUI, dentro do clique/toque/tecla (exigência dos navegadores)
        audio.start(world);
        transitions.enter(world, index);
      },
    });

  transitions = new TransitionManager({
    sceneManager,
    createGateway,
    createWorld, // carrega o universo da música escolhida sob demanda
    veil,
    // Elementos que somem ao entrar num mundo e o valor de opacidade a que voltam
    fadeTargets: [
      { el: title, opacity: 1 },
      { el: tagline, opacity: 0.75 },
    ],
    returnButton,
    label: portalLabel,
    reducedMotion,
    onStateChange: (state) => {
      // Ao sair de um mundo a música some em fade e é desconectada;
      // de volta ao Gateway, garante que nada esteja tocando.
      if (state === NavState.LEAVING) audio.stop({ fade: 0.9 });
      if (state === NavState.GATEWAY) audio.stop({ fade: 0 });
    },
  });

  returnButton.addEventListener('click', () => transitions.leave());
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && transitions.state === NavState.WORLD) transitions.leave();
  });

  // Os mundos reagem à música real. Para testar SEM músicas, abra a página com
  // ?demo no endereço (usa dados simulados).
  const useDemo = new URLSearchParams(location.search).has('demo');
  sceneManager.setAudioSource(useDemo ? new AudioSimulator() : audio);
  await sceneManager.setWorld(createGateway());
  sceneManager.start();
  playIntro(reducedMotion);

  // Facilita inspeção no console durante o desenvolvimento (ex.: renderer.info)
  if (import.meta.env.DEV) {
    window.__fiveWorlds = { sceneManager, transitions, audio, quality };
  }
}

bootstrap().catch((error) => {
  console.error('[FIVE WORLDS] Falha ao iniciar:', error);
  gsap.set([title, tagline], { opacity: 1 });
  showNotice('Não foi possível iniciar a experiência. Recarregue a página.');
});
