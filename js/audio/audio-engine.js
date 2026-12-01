import { AudioAnalyser } from './audio-analyser.js';
import { SILENT_AUDIO } from './audio-simulator.js';

/**
 * audio-engine.js
 * Responsabilidade: reproduzir a música do mundo escolhido e entregar os dados
 * de análise para os mundos.
 *
 * Grafo de áudio (uma única música por vez):
 *   <audio> -> MediaElementSource -> AnalyserNode -> fadeGain -> volumeGain -> saída
 * O analisador fica ANTES dos ganhos: baixar o volume ou fazer fade não
 * "apaga" a reação visual.
 *
 * Regras:
 *  - start() deve ser chamado dentro de um clique/toque/tecla (política dos
 *    navegadores: só há som depois de uma interação explícita).
 *  - Só uma faixa existe por vez; ao trocar ou sair, a anterior é pausada e
 *    DESCONECTADA do grafo.
 *  - Nunca inicia outra música sozinho; ao terminar a faixa, fica em silêncio.
 *  - Se o arquivo falhar, avisa de forma discreta (onNotice) e o mundo segue.
 *
 * Estados: idle · loading · playing · paused · ended · stopping · blocked · error
 */

const EXTENSIONS = ['mp3', 'm4a', 'ogg', 'wav', 'opus', 'flac', 'aac'];
const FADE_IN_SECONDS = 1.5;

/**
 * '/audio/heaven.mp3' -> tenta .mp3 primeiro e, se o arquivo não existir,
 * outros formatos comuns com o mesmo nome (heaven.m4a, heaven.ogg, ...).
 */
export function candidateUrls(audioSrc) {
  const match = /^(.*)\.([a-z0-9]+)$/i.exec(audioSrc);
  const base = match ? match[1] : audioSrc;
  const preferred = match ? match[2].toLowerCase() : null;
  const order = preferred ? [preferred, ...EXTENSIONS.filter((ext) => ext !== preferred)] : EXTENSIONS;
  return order.map((ext) => `${base}.${ext}`);
}

export class AudioEngine {
  /** @param {{ onNotice?: (message: string) => void }} [options] */
  constructor({ onNotice } = {}) {
    this.onNotice = onNotice;
    this.context = null;
    this.analyser = null;
    this.fadeGain = null;
    this.volumeGain = null;

    this.volume = 0.8;
    this.track = null; // { world, element, source, url }
    this.token = 0; // invalida tentativas e timers de faixas antigas
    this.state = 'idle';
    this.listeners = new Set();
    this.stopTimer = null;
    this.lastData = { ...SILENT_AUDIO }; // útil para inspecionar no console
  }

  // --- consulta --------------------------------------------------------

  get currentWorld() {
    return this.track?.world ?? null;
  }

  get currentTime() {
    return this.track?.element.currentTime ?? 0;
  }

  get duration() {
    const duration = this.track?.element.duration;
    return Number.isFinite(duration) ? duration : 0;
  }

  get paused() {
    return this.state === 'paused';
  }

  /** Recebe notificações de mudança de estado. Retorna a função que cancela. */
  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  // --- controle --------------------------------------------------------

  /** Começa a tocar a música de `world` (chamar dentro de um gesto do usuário). */
  start(world) {
    const token = ++this.token;
    clearTimeout(this.stopTimer);
    this.#release(this.track);
    this.track = null;

    try {
      this.#ensureContext();
    } catch (error) {
      console.error('[FIVE WORLDS] AudioContext indisponível:', error);
      this.#setState('error');
      this.#notify('Seu navegador não permite reproduzir o áudio desta experiência.');
      return;
    }

    this.analyser.reset();
    this.#setState('loading');
    this.#attempt(world, candidateUrls(world.audioSrc), 0, token);
  }

  /** Pausa e desconecta a música. `fade` em segundos (0 = imediato). */
  stop({ fade = 0.8 } = {}) {
    clearTimeout(this.stopTimer);
    const track = this.track;
    this.token++; // cancela tentativas de carregamento pendentes
    if (!track) {
      this.#setState('idle');
      return;
    }

    if (fade > 0 && this.context) {
      const now = this.context.currentTime;
      const gain = this.fadeGain.gain;
      gain.cancelScheduledValues(now);
      gain.setValueAtTime(gain.value, now);
      gain.linearRampToValueAtTime(0, now + fade);
      this.#setState('stopping');
      this.stopTimer = setTimeout(() => this.#finishStop(track), fade * 1000 + 50);
    } else {
      this.#finishStop(track);
    }
  }

  pause() {
    if (!this.track || this.state === 'stopping') return;
    this.track.element.pause();
    this.#setState('paused');
  }

  resume() {
    const track = this.track;
    if (!track || this.state === 'stopping') return;
    if (this.state === 'ended') track.element.currentTime = 0;
    this.context?.resume?.().catch(() => {});
    track.element
      .play()
      .then(() => this.track === track && this.#setState('playing'))
      .catch(() => this.#blocked());
  }

  toggle() {
    if (this.state === 'playing') this.pause();
    else if (['paused', 'ended', 'blocked'].includes(this.state)) this.resume();
  }

  /** Move a música para a fração `fraction` (0..1) da duração. */
  seek(fraction) {
    const duration = this.duration;
    if (!this.track || !duration) return;
    this.track.element.currentTime = Math.min(1, Math.max(0, fraction)) * duration;
  }

  setVolume(volume) {
    this.volume = Math.min(1, Math.max(0, volume));
    if (this.volumeGain) {
      this.volumeGain.gain.setTargetAtTime(this.volume, this.context.currentTime, 0.03);
    }
  }

  /** Dados de análise para o quadro atual (fonte de áudio do SceneManager). */
  read(delta) {
    const track = this.track;
    if (!track || !this.analyser) return SILENT_AUDIO;

    const element = track.element;
    const duration = Number.isFinite(element.duration) ? element.duration : 0;
    const progress = duration > 0 ? element.currentTime / duration : 0;
    const active = this.state === 'playing' || this.state === 'stopping';
    this.lastData = this.analyser.read(delta, progress, active && !element.paused);
    return this.lastData;
  }

  dispose() {
    this.stop({ fade: 0 });
    this.context?.close?.();
    this.context = null;
    this.listeners.clear();
  }

  // --- internos --------------------------------------------------------

  #ensureContext() {
    if (!this.context) {
      const ContextClass = globalThis.AudioContext ?? globalThis.webkitAudioContext;
      this.context = new ContextClass();
      this.analyser = new AudioAnalyser(this.context);
      this.fadeGain = this.context.createGain();
      this.volumeGain = this.context.createGain();
      this.volumeGain.gain.value = this.volume;
      this.analyser.node.connect(this.fadeGain);
      this.fadeGain.connect(this.volumeGain);
      this.volumeGain.connect(this.context.destination);
    }
    if (this.context.state === 'suspended') this.context.resume().catch(() => {});
  }

  /** Tenta o arquivo `urls[index]`; se não existir ou não abrir, tenta o próximo formato. */
  #attempt(world, urls, index, token) {
    if (token !== this.token) return;
    if (index >= urls.length) {
      console.warn('[FIVE WORLDS] Nenhum arquivo de áudio encontrado. Tentativas:', urls);
      this.#setState('error');
      this.#notify(`Não foi possível carregar a música "${world.name}". Confira o arquivo em assets/audio/.`);
      return;
    }

    const element = new Audio();
    element.preload = 'auto';
    element.src = urls[index];
    const source = this.context.createMediaElementSource(element);
    source.connect(this.analyser.node);
    const track = { world, element, source, url: urls[index] };
    this.track = track;

    const tryNext = () => {
      if (token !== this.token || this.track !== track) return;
      this.#release(track);
      this.track = null;
      this.#attempt(world, urls, index + 1, token);
    };
    element.addEventListener('error', tryNext, { once: true });
    element.addEventListener('ended', () => {
      if (this.track === track) this.#setState('ended');
    });

    // Entrada suave
    const now = this.context.currentTime;
    const gain = this.fadeGain.gain;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(0, now);
    gain.linearRampToValueAtTime(1, now + FADE_IN_SECONDS);

    element
      .play()
      .then(() => {
        if (this.track === track) this.#setState('playing');
      })
      .catch((error) => {
        if (token !== this.token || this.track !== track) return;
        if (error?.name === 'NotAllowedError') this.#blocked();
        else if (error?.name !== 'AbortError') tryNext();
      });
  }

  #blocked() {
    this.#setState('blocked');
    this.#notify('O navegador bloqueou o som. Toque na tela ou use o botão de reprodução.');
  }

  #finishStop(track) {
    if (this.track !== track) return;
    this.#release(track);
    this.track = null;
    this.#setState('idle');
  }

  /** Pausa, desconecta do grafo e libera o arquivo da memória. */
  #release(track) {
    if (!track) return;
    try {
      track.source.disconnect();
    } catch {
      /* já desconectado */
    }
    track.element.pause();
    track.element.removeAttribute('src');
    track.element.load?.();
  }

  #setState(state) {
    if (this.state === state) return;
    this.state = state;
    this.listeners.forEach((listener) => listener(state, this.track?.world ?? null));
  }

  #notify(message) {
    this.onNotice?.(message);
  }
}
