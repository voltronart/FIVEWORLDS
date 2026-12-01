import * as THREE from 'three';
import { CameraController } from './camera-controller.js';
import { SILENT_AUDIO } from '../audio/audio-simulator.js';

/**
 * scene-manager.js
 * Responsabilidade: dono do ÚNICO renderer WebGL e do ÚNICO ciclo de render.
 * Gerencia qual "mundo" está ativo, redimensionamento e descarte de recursos.
 *
 * Contrato que todo mundo (gateway e os cinco universos) deve seguir:
 *   world.scene                -> THREE.Scene
 *   await world.init(context)  -> cria recursos   (context = { renderer, camera, cameraController, quality, reducedMotion })
 *   world.update(frame)        -> a cada quadro   (frame = { delta, elapsed, camera, audio })
 *   world.resize?(size)        -> opcional        (size = { width, height, pixelRatio })
 *   world.dispose()            -> libera geometrias, materiais e texturas
 */
export class SceneManager {
  constructor({ canvas, quality, reducedMotion }) {
    this.canvas = canvas;
    this.quality = quality;
    this.reducedMotion = reducedMotion;
    this.world = null;
    this.audioSource = null;
    this.running = false;
    this.elapsed = 0;
    this.lastTime = 0;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: quality.antialias,
      powerPreference: 'high-performance',
    });
    this.renderer.setClearColor(0x030409, 1);

    this.cameraController = new CameraController({
      aspect: this.#canvasAspect(),
      reducedMotion,
    });

    this.cameraController.attach(canvas);

    this.resizeObserver = new ResizeObserver(this.#handleResize);
    this.resizeObserver.observe(canvas);
    this.#handleResize();

    canvas.addEventListener('webglcontextlost', (event) => {
      event.preventDefault();
      this.stop();
    });
    canvas.addEventListener('webglcontextrestored', () => this.start());
  }

  get camera() {
    return this.cameraController.camera;
  }

  /** Descarta o mundo atual (se houver) e ativa o novo. */
  async setWorld(world) {
    if (this.world) {
      this.world.dispose();
      this.world = null;
    }
    await world.init({
      renderer: this.renderer,
      camera: this.camera,
      cameraController: this.cameraController,
      quality: this.quality,
      reducedMotion: this.reducedMotion,
    });
    this.world = world;
    this.#notifyResize();
  }

  /** Fonte dos dados de áudio (objeto com read(delta)). Etapa 05: o motor real. */
  setAudioSource(source) {
    this.audioSource = source;
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    this.renderer.setAnimationLoop(this.#tick);
  }

  stop() {
    this.running = false;
    this.renderer.setAnimationLoop(null);
  }

  dispose() {
    this.stop();
    this.resizeObserver.disconnect();
    this.cameraController.detach();
    this.world?.dispose();
    this.renderer.dispose();
  }

  // --- internos --------------------------------------------------------

  #tick = (now) => {
    // Limita o delta: ao voltar de outra aba não há "salto" de animação
    const delta = Math.min((now - this.lastTime) / 1000, 0.1);
    this.lastTime = now;
    this.elapsed += delta;

    this.cameraController.update(this.elapsed, delta);
    if (!this.world) return;

    const audio = this.audioSource ? this.audioSource.read(delta) : SILENT_AUDIO;
    this.world.update({ delta, elapsed: this.elapsed, camera: this.camera, audio });
    this.renderer.render(this.world.scene, this.camera);
  };

  #handleResize = () => {
    const width = this.canvas.clientWidth;
    const height = this.canvas.clientHeight;
    if (!width || !height) return;

    this.renderer.setPixelRatio(
      Math.min(window.devicePixelRatio || 1, this.quality.pixelRatioCap),
    );
    this.renderer.setSize(width, height, false); // false: o CSS controla o tamanho
    this.cameraController.resize(width / height);
    this.#notifyResize();
  };

  #notifyResize() {
    this.world?.resize?.({
      width: this.canvas.clientWidth,
      height: this.canvas.clientHeight,
      pixelRatio: this.renderer.getPixelRatio(),
    });
  }

  #canvasAspect() {
    return this.canvas.clientWidth / Math.max(this.canvas.clientHeight, 1) || 16 / 9;
  }
}
