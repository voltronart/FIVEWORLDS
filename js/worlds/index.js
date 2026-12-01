/**
 * index.js (worlds)
 * Registro dos universos. Cada mundo é carregado SOB DEMANDA (import dinâmico):
 * só o código do universo escolhido é baixado, e só um mundo existe por vez.
 */
const LOADERS = {
  heaven: () => import('./heaven.js').then((m) => m.HeavenWorld),
  oceano: () => import('./oceano.js').then((m) => m.OceanoWorld),
  se: () => import('./se.js').then((m) => m.SeWorld),
  'party-anthem': () => import('./party-anthem.js').then((m) => m.PartyAnthemWorld),
  'bring-me-to-life': () => import('./bring-me-to-life.js').then((m) => m.BringMeToLifeWorld),
};

/** @param {{id: string}} world configuração de worlds-config.js */
export async function createWorld(world) {
  const load = LOADERS[world.id];
  if (!load) throw new Error(`Mundo desconhecido: ${world.id}`);
  const WorldClass = await load();
  return new WorldClass(world);
}
