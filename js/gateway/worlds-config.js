/**
 * worlds-config.js
 * Fonte única de verdade sobre os cinco mundos: nome, artista, paleta e
 * identidade do portal. Gateway, áudio e interface leem daqui.
 *
 * `style` escolhe o padrão da superfície do portal (ver portal.js):
 *   0 nuvens e raios · 1 cáusticas de água · 2 vegetação · 3 bokeh urbano · 4 vitral
 * `audioSrc` será usado na Etapa 05 (coloque os arquivos em assets/audio/).
 */
export const WORLDS = [
  {
    id: "heaven",
    name: "Heaven",
    artist: "Bryan Adams",
    style: 0,
    palette: { deep: "#4a2f0e", mid: "#e9a944", bright: "#fff3d1" },
    audioSrc: `${import.meta.env.BASE_URL}audio/heaven.mp3`,
  },
  {
    id: "oceano",
    name: "Oceano",
    artist: "Djavan",
    style: 1,
    palette: { deep: "#03283a", mid: "#0e8fa6", bright: "#b8f4ff" },
    audioSrc: `${import.meta.env.BASE_URL}audio/oceano.mp3`,
  },
  {
    id: "se",
    name: "Se",
    artist: "Djavan",
    style: 2,
    palette: { deep: "#06301f", mid: "#1fa66a", bright: "#ffd37a" },
    audioSrc: `${import.meta.env.BASE_URL}audio/se.mp3`,
  },
  {
    id: "party-anthem",
    name: "No. 1 Party Anthem",
    artist: "Arctic Monkeys",
    style: 3,
    palette: { deep: "#120a24", mid: "#1d5a6e", bright: "#ff9a3c" },
    audioSrc: `${import.meta.env.BASE_URL}audio/party-anthem.mp3`,
  },
  {
    id: "bring-me-to-life",
    name: "Bring Me to Life",
    artist: "Evanescence",
    style: 4,
    palette: { deep: "#04061a", mid: "#2a56ff", bright: "#e6f0ff" },
    audioSrc: `${import.meta.env.BASE_URL}audio/bring-me-to-life.mp3`,
  },
];
