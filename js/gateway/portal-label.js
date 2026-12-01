/**
 * portal-label.js
 * Responsabilidade: o texto discreto (música + artista) que aparece quando
 * um portal está em foco. Só manipula o DOM; quem decide o foco é o Gateway.
 */
export class PortalLabel {
  constructor(element) {
    this.element = element;
    this.nameElement = element.querySelector('.portal-label__name');
    this.artistElement = element.querySelector('.portal-label__artist');
  }

  show(world) {
    this.nameElement.textContent = world.name;
    this.artistElement.textContent = world.artist;
    this.element.classList.add('is-visible');
  }

  /** Mantém o texto atual para que ele possa desaparecer com fade. */
  hide() {
    this.element.classList.remove('is-visible');
  }
}
