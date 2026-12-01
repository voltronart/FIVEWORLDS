/**
 * audio-analyser.js
 * Responsabilidade: transformar o som que passa pelo AnalyserNode (FFT) em
 * números simples que os mundos entendem, a cada quadro:
 *
 *   bass, mid, treble  energia nas 3 bandas (0..1, normalizada e suavizada)
 *   level              intensidade geral (0..1)
 *   peak               impulso (1 -> 0) disparado em picos de intensidade
 *   progress           posição na música (0..1), informada pelo motor
 *
 * Bandas (aproximadas): graves 20–250 Hz, médias 250–4.000 Hz, agudos
 * 4.000–20.000 Hz. É o MESMO formato do AudioSimulator, então os mundos não
 * precisam saber de onde vêm os dados.
 */

const BANDS = {
  bass: [20, 250],
  mid: [250, 4000],
  treble: [4000, 20000],
};

// Teto mínimo de normalização por banda: evita que ruído baixo vire "música alta"
const CEILING_FLOOR = { bass: 0.25, mid: 0.15, treble: 0.08 };
const CEILING_DECAY = 0.08; // por segundo: o teto desce devagar em trechos calmos
const CONTRAST = 1.5; // realça os picos de cada batida sobre o som contínuo

// Quase sem suavização na subida: os mundos já suavizam por conta própria
// (world-base.js), e suavizar duas vezes "achata" as batidas.
const ATTACK_RATE = 80;
const RELEASE_RATE = 8;

// Pico = a energia dos últimos ~0,7 s salta bem acima da média dos últimos ~8 s
// (ex.: o refrão que entra). Batidas isoladas se diluem na média curta e não contam.
const PEAK_RATIO = 1.35;
const PEAK_MARGIN = 0.03;
const PEAK_MIN_LEVEL = 0.12; // energia bruta mínima (ignora ruído de fundo)
const PRIME_LEVEL = 0.02; // a partir daqui a faixa "começou" (aquece as médias)
const PEAK_COOLDOWN = 6; // segundos entre picos (são eventos raros)
const PEAK_DECAY = 2.4;
const SHORT_AVERAGE_RATE = 1.5; // por segundo (~0,7 s)
const LONG_AVERAGE_RATE = 0.12; // por segundo (~8 s)

const BAND_WEIGHT = { bass: 0.5, mid: 0.35, treble: 0.15 };

const clamp01 = (value) => Math.min(1, Math.max(0, value));
const follow = (current, target, rate, delta) =>
  current + (target - current) * (1 - Math.exp(-rate * delta));

export class AudioAnalyser {
  /** @param {AudioContext} context */
  constructor(context, { fftSize = 2048 } = {}) {
    this.node = context.createAnalyser();
    this.node.fftSize = fftSize;
    this.node.smoothingTimeConstant = 0.6;
    this.node.minDecibels = -90;
    this.node.maxDecibels = -25;

    this.spectrum = new Uint8Array(this.node.frequencyBinCount);

    // Converte as faixas de Hz em intervalos de "bins" do FFT
    const hzPerBin = context.sampleRate / fftSize;
    const lastBin = this.spectrum.length - 1;
    this.ranges = {};
    for (const [name, [lowHz, highHz]] of Object.entries(BANDS)) {
      const first = Math.max(1, Math.ceil(lowHz / hzPerBin));
      const last = Math.min(lastBin, Math.max(first, Math.floor(highHz / hzPerBin)));
      this.ranges[name] = [first, last];
    }

    this.data = { bass: 0, mid: 0, treble: 0, level: 0, peak: 0, progress: 0 };
    this.reset();
  }

  /** Zera o estado (usado ao trocar de música). */
  reset() {
    this.ceiling = { bass: 0.35, mid: 0.25, treble: 0.15 };
    this.shortAverage = 0;
    this.longAverage = 0;
    this.primed = false;
    this.activeTime = 0; // segundos de música analisados desde o início da faixa
    this.cooldown = PEAK_COOLDOWN; // não dispara pico logo no início da faixa
    this.peak = 0;
    for (const key of Object.keys(this.data)) this.data[key] = 0;
  }

  /**
   * @param {number} delta  segundos desde o último quadro
   * @param {number} progress  posição na música (0..1)
   * @param {boolean} active  false quando pausado/carregando: os valores decaem a zero
   */
  read(delta, progress = 0, active = true) {
    const dt = Math.min(Math.max(delta, 0), 0.1);
    const out = this.data;

    const normalized = { bass: 0, mid: 0, treble: 0 };
    let rawLevel = 0;
    if (active) {
      this.node.getByteFrequencyData(this.spectrum);
      for (const name of Object.keys(BANDS)) {
        const raw = this.#bandEnergy(name);
        const ceiling = Math.max(
          raw,
          this.ceiling[name] * Math.exp(-CEILING_DECAY * dt),
          CEILING_FLOOR[name],
        );
        this.ceiling[name] = ceiling;
        normalized[name] = Math.pow(clamp01(raw / ceiling), CONTRAST);
        rawLevel += raw * BAND_WEIGHT[name];
      }
    }

    // Os picos usam a energia BRUTA: a normalização iguala trechos calmos e
    // fortes, o que esconderia justamente o salto que queremos detectar.
    this.#detectPeak(rawLevel, dt, active);

    for (const name of Object.keys(BANDS)) {
      const target = normalized[name];
      out[name] = follow(out[name], target, target > out[name] ? ATTACK_RATE : RELEASE_RATE, dt);
    }
    out.level = clamp01(0.5 * out.bass + 0.35 * out.mid + 0.15 * out.treble);
    out.peak = this.peak;
    out.progress = clamp01(progress);
    return out;
  }

  /** Energia (RMS, 0..1) dos bins de uma banda. */
  #bandEnergy(name) {
    const [first, last] = this.ranges[name];
    let sum = 0;
    for (let i = first; i <= last; i++) {
      const value = this.spectrum[i] / 255;
      sum += value * value;
    }
    return Math.sqrt(sum / (last - first + 1));
  }

  /** Pico: a energia recente salta bem acima da média de longo prazo. */
  #detectPeak(instant, dt, active) {
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.peak *= Math.exp(-PEAK_DECAY * dt);
    if (!active) return;

    // Primeira leitura com som: aquece as médias para o começo da faixa não virar "pico"
    if (!this.primed) {
      if (instant < PRIME_LEVEL) return;
      this.primed = true;
      this.shortAverage = instant;
      this.longAverage = instant;
    }

    this.shortAverage = follow(this.shortAverage, instant, SHORT_AVERAGE_RATE, dt);
    if (
      this.cooldown === 0 &&
      this.shortAverage > PEAK_MIN_LEVEL &&
      this.shortAverage > this.longAverage * PEAK_RATIO + PEAK_MARGIN
    ) {
      this.peak = 1;
      this.cooldown = PEAK_COOLDOWN;
    }
    // Nos primeiros segundos a média é cumulativa (converge rápido para o nível
    // real da faixa); depois vira a média exponencial de ~8 s.
    this.activeTime += dt;
    const longRate = Math.max(LONG_AVERAGE_RATE, 1 / (this.activeTime + 1));
    this.longAverage = follow(this.longAverage, instant, longRate, dt);
  }
}
