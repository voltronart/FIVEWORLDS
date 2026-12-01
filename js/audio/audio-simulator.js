/**
 * audio-simulator.js
 * PROVISÓRIO (Etapa 06): gera dados de "música" artificiais para os mundos
 * poderem reagir antes do motor de áudio real existir (Etapa 05).
 * A Etapa 05 troca esta fonte pelo analisador de verdade, que entrega o MESMO
 * formato de dados — os mundos não precisam mudar.
 *
 * Formato (todos de 0 a 1):
 *   bass, mid, treble  intensidade em cada banda (já suavizada pelo motor)
 *   level              intensidade geral
 *   peak               impulso que decai após picos de intensidade
 *   progress           posição na música (0 = começo, 1 = fim)
 */

export const SILENT_AUDIO = Object.freeze({
  bass: 0,
  mid: 0,
  treble: 0,
  level: 0,
  peak: 0,
  progress: 0,
});

const clamp01 = (value) => Math.min(1, Math.max(0, value));
const fract = (value) => value - Math.floor(value);
const hash = (n) => fract(Math.sin(n * 12.9898) * 43758.5453);

export class AudioSimulator {
  constructor({ bpm = 104, duration = 200 } = {}) {
    this.beatLength = 60 / bpm;
    this.duration = duration;
    this.time = 0;
    this.peak = 0;
    this.lastBeat = -1;
    this.data = { bass: 0, mid: 0, treble: 0, level: 0, peak: 0, progress: 0 };
  }

  read(delta) {
    this.time += Math.min(delta, 0.1);
    const t = this.time;
    const beat = t / this.beatLength;
    const beatIndex = Math.floor(beat);
    const beatPhase = beat - beatIndex;

    // A "música" tem seções: a energia sobe e desce devagar
    const section = 0.6 + 0.4 * Math.sin(t * 0.045 - 1.2);
    const accent = beatIndex % 4 === 0 ? 1 : beatIndex % 4 === 2 ? 0.8 : 0.5;
    const kick = Math.exp(-beatPhase * 5.5) * accent;
    const hat = Math.exp(-((beat * 2) % 1) * 8) * (0.35 + 0.65 * hash(Math.floor(beat * 2)));

    if (beatIndex !== this.lastBeat) {
      this.lastBeat = beatIndex;
      if (beatIndex % 16 === 0) this.peak = 1; // pico a cada 16 batidas
    }
    this.peak *= Math.exp(-2.4 * Math.min(delta, 0.1));

    const bass = clamp01((0.12 + 0.88 * kick) * section);
    const mid = clamp01((0.38 + 0.3 * Math.sin(t * 0.8) + 0.2 * Math.sin(t * 1.9 + 1.3)) * (0.7 + 0.3 * section));
    const treble = clamp01((0.1 + 0.9 * hat) * (0.5 + 0.5 * section));

    const out = this.data;
    out.bass = bass;
    out.mid = mid;
    out.treble = treble;
    out.level = clamp01(bass * 0.5 + mid * 0.35 + treble * 0.15);
    out.peak = this.peak;
    out.progress = (t % this.duration) / this.duration;
    return out;
  }
}
