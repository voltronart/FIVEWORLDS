import * as THREE from 'three';

/**
 * camera-controller.js
 * Responsabilidade: a câmera principal e o controle dela pelo usuário.
 *
 * Não é uma câmera livre: o usuário "espia" a cena dentro de limites fixos,
 * preservando a composição cinematográfica.
 *
 *   Desktop: a posição do mouse define o deslocamento desejado (-1..1 em cada eixo).
 *            Ao sair da tela, a câmera volta ao repouso.
 *   Toque:   arrastar o dedo move a câmera (a cena acompanha o dedo).
 *            Ao soltar, ela volta ao repouso depois de um instante.
 *
 * O movimento passa por uma mola amortecida: isso dá suavização e inércia
 * (leve ultrapassagem e acomodação) sem nenhum cálculo de física pesado.
 */

const REST_DISTANCE = 14;

// Quanto a câmera pode se deslocar quando o controle está no extremo (1.0)
const LIMITS = {
  landscape: { moveX: 2.4, moveY: 1.3, lookX: 1.2, lookY: 0.6 },
  portrait: { moveX: 1.2, moveY: 1.6, lookX: 0.6, lookY: 0.8 },
};

const SPRING_STIFFNESS = 14;
const TOUCH_DRAG_RANGE = 0.6; // fração da tela que leva o controle de 0 a 1
const TOUCH_RETURN_DELAY = 1.2; // segundos até voltar ao repouso depois de soltar
const DRAG_THRESHOLD_PX = 8; // abaixo disso, é um toque (tap), não um arraste

export class CameraController {
  constructor({ aspect, reducedMotion }) {
    this.reducedMotion = reducedMotion;
    this.camera = new THREE.PerspectiveCamera(55, aspect, 0.1, 200);
    this.restPosition = new THREE.Vector3(0, 0, REST_DISTANCE);
    this.lookTarget = new THREE.Vector3(0, 0, 0);

    // Controle desejado (target), controle atual (position) e velocidade da mola
    this.target = new THREE.Vector2();
    this.position = new THREE.Vector2();
    this.velocity = new THREE.Vector2();

    this.enabled = true; // desligado durante as transições

    // "Voo": pose alternativa que a câmera assume quando weight > 0.
    // weight 0 = controle normal do usuário, 1 = exatamente na pose do voo.
    // O TransitionManager anima o weight com GSAP.
    this.flight = {
      weight: 0,
      position: new THREE.Vector3(),
      look: new THREE.Vector3(),
    };
    this.lookScratch = new THREE.Vector3();
    this.didDrag = false; // true se o último gesto de toque foi um arraste (não um tap)
    this.time = 0;

    this.element = null;
    this.activeTouchId = null;
    this.lastTouch = { x: 0, y: 0 };
    this.dragDistance = 0;
    this.returnAt = Infinity;
    this.limits = LIMITS.landscape;

    this.resize(aspect);
    this.update(0, 0); // posiciona a câmera antes do primeiro quadro
  }

  /** Começa a ouvir mouse e toque neste elemento (o canvas). */
  attach(element) {
    this.detach();
    this.element = element;
    element.addEventListener('pointermove', this.#onPointerMove);
    element.addEventListener('pointerleave', this.#onPointerLeave);
    element.addEventListener('pointerdown', this.#onPointerDown);
    element.addEventListener('pointerup', this.#onPointerEnd);
    element.addEventListener('pointercancel', this.#onPointerEnd);
  }

  detach() {
    if (!this.element) return;
    this.element.removeEventListener('pointermove', this.#onPointerMove);
    this.element.removeEventListener('pointerleave', this.#onPointerLeave);
    this.element.removeEventListener('pointerdown', this.#onPointerDown);
    this.element.removeEventListener('pointerup', this.#onPointerEnd);
    this.element.removeEventListener('pointercancel', this.#onPointerEnd);
    this.element = null;
  }

  resize(aspect) {
    this.camera.aspect = aspect;
    // Em telas verticais, recua a câmera para manter a composição visível
    this.restPosition.z = aspect < 1 ? REST_DISTANCE + (1 - aspect) * 10 : REST_DISTANCE;
    this.limits = aspect >= 1.15 ? LIMITS.landscape : LIMITS.portrait;
    this.camera.updateProjectionMatrix();
  }

  update(elapsed, delta) {
    this.time += delta;
    this.#updateTouchReturn();
    this.#stepSpring(delta);

    const { moveX, moveY, lookX, lookY } = this.limits;
    // Com movimento reduzido: amplitude menor e sem "respiração" ociosa
    const amplitude = this.reducedMotion ? 0.35 : 1;
    const breathe = this.reducedMotion ? 0 : 1;
    const px = this.position.x * amplitude;
    const py = this.position.y * amplitude;

    this.camera.position.set(
      this.restPosition.x + px * moveX + Math.sin(elapsed * 0.11) * 0.7 * breathe,
      this.restPosition.y + py * moveY + Math.cos(elapsed * 0.083) * 0.4 * breathe,
      this.restPosition.z + Math.sin(elapsed * 0.05) * 0.5 * breathe,
    );
    this.lookScratch.set(
      this.lookTarget.x + px * lookX,
      this.lookTarget.y + py * lookY,
      this.lookTarget.z,
    );

    if (this.flight.weight > 0) {
      this.camera.position.lerp(this.flight.position, this.flight.weight);
      this.lookScratch.lerp(this.flight.look, this.flight.weight);
    }
    this.camera.lookAt(this.lookScratch);
  }

  /** Define o destino do voo (posição da câmera e ponto observado). */
  setFlightPose(position, look) {
    this.flight.position.copy(position);
    this.flight.look.copy(look);
  }

  /** Liga/desliga o controle do usuário. Ao desligar, a câmera volta ao repouso. */
  setEnabled(enabled) {
    this.enabled = enabled;
    if (!enabled) this.target.set(0, 0);
  }

  // --- mola ------------------------------------------------------------

  #stepSpring(delta) {
    const dt = Math.min(delta, 0.05);
    // Amortecimento ligeiramente abaixo do crítico = um toque de inércia.
    // Com movimento reduzido, amortecimento crítico = sem ultrapassagem.
    const dampingRatio = this.reducedMotion ? 1 : 0.8;
    const damping = 2 * Math.sqrt(SPRING_STIFFNESS) * dampingRatio;

    for (const axis of ['x', 'y']) {
      const acceleration =
        SPRING_STIFFNESS * (this.target[axis] - this.position[axis]) -
        damping * this.velocity[axis];
      this.velocity[axis] += acceleration * dt;
      this.position[axis] += this.velocity[axis] * dt;
      // Limite rígido: nunca passa de 105% do alcance definido
      this.position[axis] = THREE.MathUtils.clamp(this.position[axis], -1.05, 1.05);
    }
  }

  #updateTouchReturn() {
    if (this.time >= this.returnAt) {
      this.target.set(0, 0);
      this.returnAt = Infinity;
    }
  }

  // --- entrada ---------------------------------------------------------

  #onPointerMove = (event) => {
    if (!this.enabled) return;

    if (event.pointerType === 'touch') {
      this.#dragTouch(event);
      return;
    }

    // Mouse/caneta: a posição na tela define o deslocamento desejado
    const rect = this.element.getBoundingClientRect();
    this.target.set(
      THREE.MathUtils.clamp(((event.clientX - rect.left) / rect.width) * 2 - 1, -1, 1),
      THREE.MathUtils.clamp(-(((event.clientY - rect.top) / rect.height) * 2 - 1), -1, 1),
    );
  };

  #onPointerLeave = (event) => {
    if (event.pointerType === 'touch') return;
    this.target.set(0, 0); // retorno gradual: a mola cuida da suavidade
  };

  #onPointerDown = (event) => {
    if (event.pointerType !== 'touch' || this.activeTouchId !== null) return;
    this.activeTouchId = event.pointerId;
    this.lastTouch.x = event.clientX;
    this.lastTouch.y = event.clientY;
    this.dragDistance = 0;
    this.didDrag = false;
    this.returnAt = Infinity;
  };

  #onPointerEnd = (event) => {
    if (event.pointerId !== this.activeTouchId) return;
    this.activeTouchId = null;
    this.returnAt = this.time + TOUCH_RETURN_DELAY;
  };

  #dragTouch(event) {
    if (event.pointerId !== this.activeTouchId) return;

    const dx = event.clientX - this.lastTouch.x;
    const dy = event.clientY - this.lastTouch.y;
    this.lastTouch.x = event.clientX;
    this.lastTouch.y = event.clientY;

    this.dragDistance += Math.hypot(dx, dy);
    if (this.dragDistance > DRAG_THRESHOLD_PX) this.didDrag = true;

    const rect = this.element.getBoundingClientRect();
    // A cena acompanha o dedo: arrastar para a direita move a câmera para a esquerda
    this.target.x = THREE.MathUtils.clamp(
      this.target.x - dx / (rect.width * TOUCH_DRAG_RANGE),
      -1,
      1,
    );
    this.target.y = THREE.MathUtils.clamp(
      this.target.y + dy / (rect.height * TOUCH_DRAG_RANGE),
      -1,
      1,
    );
  }
}
