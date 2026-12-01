import gsap from 'gsap';
import * as THREE from 'three';

/**
 * transition-manager.js
 * Responsabilidade: a máquina de estados da navegação e as transições
 * cinematográficas entre o Gateway e os mundos.
 *
 *   GATEWAY --enter()--> ENTERING --> WORLD --leave()--> LEAVING --> GATEWAY
 *
 * Regras:
 *  - enter() só vale em GATEWAY e leave() só vale em WORLD: qualquer clique
 *    repetido durante uma transição é ignorado.
 *  - Só um mundo existe por vez: SceneManager.setWorld() descarta o anterior.
 *  - Este módulo NÃO toca em áudio. A música (Etapa 05) se conecta aos
 *    eventos de estado (onStateChange).
 *
 * Entrada:  o portal escolhido se destaca, a câmera avança até ele, partículas
 *           e luz envolvem a tela, um véu com as cores do mundo cobre tudo,
 *           troca-se de cena e a câmera "chega" ao novo universo.
 * Retorno:  o inverso — o véu cobre a tela, o Gateway é recriado e a câmera
 *           emerge do portal de onde o usuário saiu.
 */

export const NavState = Object.freeze({
  GATEWAY: 'gateway',
  ENTERING: 'entering',
  WORLD: 'world',
  LEAVING: 'leaving',
});

// Ponto de partida da câmera ao chegar num mundo (ela recua até o repouso)
const ARRIVAL_POSITION = new THREE.Vector3(0, 0, 6);
const ARRIVAL_LOOK = new THREE.Vector3(0, 0, 0);

/** Converte uma timeline GSAP em Promise que resolve quando ela termina. */
const play = (timeline) =>
  new Promise((resolve) => timeline.eventCallback('onComplete', resolve));

export class TransitionManager {
  #state = NavState.GATEWAY;

  /**
   * @param {object} options
   * @param {object} options.sceneManager
   * @param {() => object} options.createGateway   fábrica de Gateway (já com seus handlers)
   * @param {(world: object) => object|Promise<object>} options.createWorld  fábrica (pode ser assíncrona) do mundo de uma música
   * @param {HTMLElement} options.veil             véu de tela cheia
   * @param {{el: HTMLElement, opacity: number}[]} options.fadeTargets  elementos que somem ao entrar
   * @param {HTMLElement} options.returnButton
   * @param {{show: Function, hide: Function}} options.label
   * @param {boolean} options.reducedMotion
   * @param {(state: string, world: object|null) => void} [options.onStateChange]
   */
  constructor({
    sceneManager,
    createGateway,
    createWorld,
    veil,
    fadeTargets,
    returnButton,
    label,
    reducedMotion,
    onStateChange,
  }) {
    this.sceneManager = sceneManager;
    this.createGateway = createGateway;
    this.createWorld = createWorld;
    this.veil = veil;
    this.fadeTargets = fadeTargets;
    this.returnButton = returnButton;
    this.label = label;
    this.reducedMotion = reducedMotion;
    this.onStateChange = onStateChange;

    this.currentWorld = null;
    this.currentIndex = -1;
  }

  get state() {
    return this.#state;
  }

  get camera() {
    return this.sceneManager.cameraController;
  }

  // --- entrada ---------------------------------------------------------

  async enter(world, index) {
    if (this.#state !== NavState.GATEWAY) return;
    this.#setState(NavState.ENTERING, world);

    const gateway = this.sceneManager.world;
    try {
      gateway.interactive = false;
      this.camera.setEnabled(false);
      this.#paintVeil(world.palette);
      gsap.killTweensOf(this.fadeTargets.map((target) => target.el)); // encerra a abertura, se ainda rodando

      // O mundo é carregado enquanto a câmera avança (carregamento sob demanda)
      const worldPromise = Promise.resolve().then(() => this.createWorld(world));
      worldPromise.catch(() => {}); // o erro, se houver, é tratado no await abaixo

      await play(
        this.reducedMotion
          ? this.#fadeOut(true)
          : this.#approach(gateway, gateway.getPortalPose(index)),
      );

      // Troca de cena: o Gateway é descartado, o mundo escolhido assume
      const worldInstance = await worldPromise;
      this.currentWorld = world;
      this.currentIndex = index;
      this.camera.setFlightPose(ARRIVAL_POSITION, ARRIVAL_LOOK);
      this.camera.flight.weight = this.reducedMotion ? 0 : 1;
      await this.sceneManager.setWorld(worldInstance);

      await play(this.#arrive(world));

      this.camera.setEnabled(true);
      this.#setState(NavState.WORLD, world);
      this.#showReturnButton();
    } catch (error) {
      console.error('[FIVE WORLDS] Falha na transição de entrada:', error);
      await this.#recover();
    }
  }

  // --- retorno ---------------------------------------------------------

  async leave() {
    if (this.#state !== NavState.WORLD) return;
    const world = this.currentWorld;
    const index = this.currentIndex;
    this.#setState(NavState.LEAVING, world);

    try {
      this.#hideReturnButton();
      this.label.hide();
      this.camera.setEnabled(false);

      await play(this.reducedMotion ? this.#fadeOut(false) : this.#pullIn());

      const gateway = this.createGateway();
      gateway.interactive = false;
      await this.sceneManager.setWorld(gateway);

      // A câmera começa diante do portal de onde o usuário saiu e recua até o repouso
      const pose = gateway.getPortalPose(index);
      this.camera.setFlightPose(pose.position, pose.look);
      this.camera.flight.weight = this.reducedMotion ? 0 : 1;
      gateway.setSurge(this.reducedMotion ? 0 : 1);

      await play(this.#emerge(gateway));

      gateway.interactive = true;
      this.camera.setEnabled(true);
      this.currentWorld = null;
      this.currentIndex = -1;
      this.#setState(NavState.GATEWAY, null);
    } catch (error) {
      console.error('[FIVE WORLDS] Falha na transição de retorno:', error);
      await this.#recover();
    }
  }

  // --- timelines -------------------------------------------------------

  /** Câmera avança até o portal; partículas e luz envolvem a tela; véu cobre. */
  #approach(gateway, pose) {
    const { flight } = this.camera;
    this.camera.setFlightPose(pose.position, pose.look);
    flight.weight = 0;
    const surge = { value: 0 };

    const timeline = gsap
      .timeline()
      .to(this.#fadeElements(), { opacity: 0, duration: 0.9, ease: 'power2.out' }, 0)
      .to(flight, { weight: 1, duration: 2.7, ease: 'power3.in' }, 0.2)
      .to(
        surge,
        { value: 1, duration: 1.8, ease: 'power2.in', onUpdate: () => gateway.setSurge(surge.value) },
        0.4,
      )
      .call(() => this.label.hide(), null, 1.0)
      .to(this.veil, { opacity: 1, duration: 1.0, ease: 'power2.in' }, 1.9);
    return timeline;
  }

  /** Câmera chega ao mundo (recua até o repouso) enquanto o véu se dissolve. */
  #arrive(world) {
    const timeline = gsap.timeline();
    if (this.reducedMotion) {
      timeline.to(this.veil, { opacity: 0, duration: 0.6, ease: 'none' }, 0);
    } else {
      timeline
        .to(this.camera.flight, { weight: 0, duration: 2.4, ease: 'power3.out' }, 0)
        .to(this.veil, { opacity: 0, duration: 1.6, ease: 'power2.out' }, 0.1);
    }
    timeline.call(() => this.label.show(world), null, this.reducedMotion ? 0.3 : 1.2);
    return timeline;
  }

  /** Saída do mundo: leve avanço da câmera enquanto o véu cobre a tela. */
  #pullIn() {
    const { flight } = this.camera;
    this.camera.setFlightPose(ARRIVAL_POSITION, ARRIVAL_LOOK);
    flight.weight = 0;
    return gsap
      .timeline()
      .to(flight, { weight: 1, duration: 1.1, ease: 'power2.in' }, 0)
      .to(this.veil, { opacity: 1, duration: 1.0, ease: 'power2.in' }, 0.4);
  }

  /** Câmera emerge do portal, o véu se dissolve e o Gateway reaparece. */
  #emerge(gateway) {
    const { flight } = this.camera;
    const surge = { value: this.reducedMotion ? 0 : 1 };
    const timeline = gsap.timeline();

    if (this.reducedMotion) {
      timeline.to(this.veil, { opacity: 0, duration: 0.6, ease: 'none' }, 0);
    } else {
      timeline
        .to(flight, { weight: 0, duration: 2.6, ease: 'power3.out' }, 0)
        .to(this.veil, { opacity: 0, duration: 1.8, ease: 'power2.out' }, 0.3)
        .to(
          surge,
          { value: 0, duration: 2.0, ease: 'power2.out', onUpdate: () => gateway.setSurge(surge.value) },
          0.2,
        );
    }
    this.fadeTargets.forEach(({ el, opacity }) => {
      timeline.to(el, { opacity, duration: this.reducedMotion ? 0.6 : 1.2, ease: 'power2.out' }, this.reducedMotion ? 0 : 1.4);
    });
    return timeline;
  }

  /** Variante para movimento reduzido: apenas escurece (sem voo de câmera). */
  #fadeOut(includeTitle) {
    const timeline = gsap.timeline();
    if (includeTitle) timeline.to(this.#fadeElements(), { opacity: 0, duration: 0.4, ease: 'none' }, 0);
    timeline.to(this.veil, { opacity: 1, duration: 0.6, ease: 'none' }, 0);
    return timeline;
  }

  // --- auxiliares ------------------------------------------------------

  #setState(state, world) {
    this.#state = state;
    this.onStateChange?.(state, world);
  }

  #fadeElements() {
    return this.fadeTargets.map((target) => target.el);
  }

  #paintVeil(palette) {
    this.veil.style.setProperty('--veil-core', palette.bright);
    this.veil.style.setProperty('--veil-mid', palette.mid);
    this.veil.style.setProperty('--veil-deep', palette.deep);
  }

  #showReturnButton() {
    this.returnButton.hidden = false;
    gsap.fromTo(this.returnButton, { opacity: 0 }, { opacity: 1, duration: 0.8, ease: 'power2.out' });
    this.returnButton.focus?.({ preventScroll: true });
  }

  #hideReturnButton() {
    gsap.killTweensOf(this.returnButton);
    gsap.to(this.returnButton, {
      opacity: 0,
      duration: 0.3,
      onComplete: () => {
        this.returnButton.hidden = true;
      },
    });
  }

  /** Se algo falhar no meio de uma transição, volta a um Gateway funcional. */
  async #recover() {
    try {
      gsap.killTweensOf([this.veil, this.camera.flight, ...this.#fadeElements()]);
      this.veil.style.opacity = 0;
      this.camera.flight.weight = 0;
      this.returnButton.hidden = true;
      this.label.hide();

      if (!this.sceneManager.world?.isGateway) {
        await this.sceneManager.setWorld(this.createGateway());
      }
      this.sceneManager.world.interactive = true;
      this.sceneManager.world.setSurge?.(0);
      this.fadeTargets.forEach(({ el, opacity }) => gsap.set(el, { opacity }));
      this.camera.setEnabled(true);
    } catch (error) {
      console.error('[FIVE WORLDS] Não foi possível recuperar o Gateway:', error);
    } finally {
      this.currentWorld = null;
      this.currentIndex = -1;
      this.#setState(NavState.GATEWAY, null);
    }
  }
}
