import * as THREE from 'three';
import { WORLDS } from './worlds-config.js';
import { Portal } from './portal.js';
import { SpaceParticles } from './space-particles.js';

/**
 * gateway.js
 * Responsabilidade: a cena do Gateway. Monta o ambiente, dispõe os cinco
 * portais (arco no desktop, caminho vertical no celular) e traduz a interação
 * (mouse, toque, teclado) em estados de destaque.
 *
 * Etapa 02: destaque, esmaecimento dos demais e seleção.
 * Etapa 04: a seleção dispara a viagem (TransitionManager); `interactive`
 * bloqueia toda interação enquanto uma transição está em andamento.
 *
 * Segue o contrato de mundo definido em scene-manager.js.
 */

const LANDSCAPE_MIN_ASPECT = 1.15;
const FACING_TARGET = new THREE.Vector3(0, 0, 8); // os portais "olham" para o espectador

export class Gateway {
  /**
   * @param {object} handlers
   * @param {(world: object|null) => void} handlers.onFocusChange  portal em foco (hover/teclado/seleção)
   * @param {(world: object|null, index: number) => void} handlers.onSelect  portal escolhido (null = seleção removida)
   */
  constructor({ onFocusChange, onSelect } = {}) {
    this.onFocusChange = onFocusChange;
    this.onSelect = onSelect;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x030409);

    this.portals = [];
    this.spaceParticles = null;
    this.isGateway = true; // marcador usado pelo TransitionManager
    this.interactive = true; // desligado durante as transições

    this.hoverIndex = -1;
    this.keyboardIndex = -1;
    this.selectedIndex = -1;
    this.lastLabelIndex = -1;
    this.pointerInside = false;
    this.aspect = 16 / 9;

    this.raycaster = new THREE.Raycaster();
    this.ndc = new THREE.Vector2();
  }

  async init({ renderer, camera, cameraController, quality, reducedMotion }) {
    this.canvas = renderer.domElement;
    this.camera = camera;
    this.cameraController = cameraController;

    this.spaceParticles = new SpaceParticles(quality.particleCount);
    this.scene.add(this.spaceParticles.points);

    this.portals = WORLDS.map((world, index) => new Portal(world, index, { quality, reducedMotion }));
    this.hitMeshes = this.portals.map((portal) => portal.hitMesh);
    this.portals.forEach((portal) => this.scene.add(portal.group));

    const pixelRatio = renderer.getPixelRatio();
    this.spaceParticles.setPixelRatio(pixelRatio);
    this.portals.forEach((portal) => portal.setPixelRatio(pixelRatio));

    this.#layout();
    this.#addListeners();
  }

  update({ delta, elapsed }) {
    this.spaceParticles.update(elapsed);

    // Detecção sob o mouse a cada quadro (a câmera se move mesmo com o mouse parado)
    this.hoverIndex = this.interactive && this.pointerInside ? this.#pick() : -1;
    this.canvas.style.cursor = this.hoverIndex >= 0 ? 'pointer' : '';

    this.#applyFocusStates();

    for (const portal of this.portals) portal.update(delta, elapsed);
  }

  resize({ width, height, pixelRatio }) {
    if (!this.portals.length) return;
    this.aspect = width / height;
    this.spaceParticles.setPixelRatio(pixelRatio);
    this.portals.forEach((portal) => portal.setPixelRatio(pixelRatio));
    this.#layout();
  }

  /**
   * Posição da câmera diante do portal e ponto observado (o centro do portal).
   * Usada pelo TransitionManager para "entrar" e "sair" do portal.
   */
  getPortalPose(index) {
    const portal = this.portals[index];
    const center = new THREE.Vector3(portal.group.position.x, portal.baseY, portal.group.position.z);
    const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(portal.group.quaternion);
    return { position: center.clone().addScaledVector(forward, 0.9), look: center };
  }

  /** 0 = normal, 1 = poeira estelar em surto de energia (transições). */
  setSurge(value) {
    this.spaceParticles?.setBoost(value);
  }

  dispose() {
    this.#removeListeners();
    this.portals.forEach((portal) => {
      this.scene.remove(portal.group);
      portal.dispose();
    });
    this.portals = [];
    if (this.spaceParticles) {
      this.scene.remove(this.spaceParticles.points);
      this.spaceParticles.dispose();
      this.spaceParticles = null;
    }
    if (this.canvas) this.canvas.style.cursor = '';
  }

  // --- disposição ------------------------------------------------------

  #layout() {
    const landscape = this.aspect >= LANDSCAPE_MIN_ASPECT;
    const count = this.portals.length;
    const middle = (count - 1) / 2;

    this.portals.forEach((portal, i) => {
      const t = i - middle;

      if (landscape) {
        // Arco que abraça o espectador: as pontas ficam mais perto da câmera
        const radius = 13;
        const theta = t * 0.42;
        portal.group.position.set(Math.sin(theta) * radius, 0, -Math.cos(theta) * radius);
        portal.baseY = -1.0 + t * t * 0.18;
        portal.baseScale = 2.1;
      } else {
        // Caminho vertical em "S" para telas em pé
        portal.group.position.set(Math.sin(t * 0.9) * 1.6, 0, -10);
        portal.baseY = -t * 3.3 - 0.8;
        portal.baseScale = 1.7;
      }

      portal.group.position.y = portal.baseY;
      portal.group.scale.setScalar(portal.baseScale);
      FACING_TARGET.y = portal.baseY;
      portal.group.lookAt(FACING_TARGET);
      portal.group.updateMatrixWorld(true);
    });
  }

  // --- estados de destaque --------------------------------------------

  #applyFocusStates() {
    // Durante transições, só o portal escolhido permanece em foco
    const focusIndex = this.interactive
      ? this.hoverIndex >= 0 ? this.hoverIndex : this.keyboardIndex
      : -1;
    const hasSelection = this.selectedIndex >= 0;
    const hasEmphasis = focusIndex >= 0 || hasSelection;

    this.portals.forEach((portal, i) => {
      const emphasized = i === focusIndex || i === this.selectedIndex;
      portal.hoverTarget = emphasized ? 1 : 0;
      // Selecionado: os demais apagam quase totalmente. Só hover: apagam pela metade.
      portal.dimTarget = hasEmphasis && !emphasized ? (hasSelection ? 1 : 0.45) : 0;
    });

    const labelIndex = focusIndex >= 0 ? focusIndex : this.selectedIndex;
    if (labelIndex !== this.lastLabelIndex) {
      this.lastLabelIndex = labelIndex;
      this.onFocusChange?.(labelIndex >= 0 ? WORLDS[labelIndex] : null);
    }
  }

  #select(index) {
    this.selectedIndex = index;
    this.onSelect?.(index >= 0 ? WORLDS[index] : null, index);
  }

  // --- interação -------------------------------------------------------

  #setPointer(event) {
    const rect = this.canvas.getBoundingClientRect();
    this.ndc.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.ndc.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  }

  #pick() {
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const hits = this.raycaster.intersectObjects(this.hitMeshes, false);
    return hits.length ? hits[0].object.userData.portalIndex : -1;
  }

  #onPointerMove = (event) => {
    if (event.pointerType === 'touch') return; // no toque não existe "passar por cima"
    this.#setPointer(event);
    this.pointerInside = true;
    this.keyboardIndex = -1;
  };

  #onPointerLeave = () => {
    this.pointerInside = false;
  };

  // O evento "click" cobre mouse e toque (tap)
  #onClick = (event) => {
    if (!this.interactive) return;
    if (this.cameraController.didDrag) return; // arrastar a câmera não é clicar num portal
    this.#setPointer(event);
    this.#select(this.#pick());
  };

  #onKeyDown = (event) => {
    if (!this.interactive) return;
    const count = this.portals.length;

    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      this.keyboardIndex = this.keyboardIndex < 0 ? 0 : (this.keyboardIndex + 1) % count;
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      this.keyboardIndex =
        this.keyboardIndex < 0 ? count - 1 : (this.keyboardIndex - 1 + count) % count;
    } else if ((event.key === 'Enter' || event.key === ' ') && this.keyboardIndex >= 0) {
      this.#select(this.keyboardIndex);
    } else if (event.key === 'Escape') {
      this.keyboardIndex = -1;
      this.#select(-1);
    } else {
      return;
    }
    event.preventDefault();
  };

  #addListeners() {
    this.canvas.addEventListener('pointermove', this.#onPointerMove);
    this.canvas.addEventListener('pointerleave', this.#onPointerLeave);
    this.canvas.addEventListener('click', this.#onClick);
    window.addEventListener('keydown', this.#onKeyDown);
  }

  #removeListeners() {
    if (!this.canvas) return;
    this.canvas.removeEventListener('pointermove', this.#onPointerMove);
    this.canvas.removeEventListener('pointerleave', this.#onPointerLeave);
    this.canvas.removeEventListener('click', this.#onClick);
    window.removeEventListener('keydown', this.#onKeyDown);
  }
}
