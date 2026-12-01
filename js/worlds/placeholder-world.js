import * as THREE from 'three';
import { SpaceParticles, hexToVec3 } from '../gateway/space-particles.js';

/**
 * placeholder-world.js
 * PROVISÓRIO (Etapa 04): destino das transições até os cinco universos reais
 * existirem (Etapa 06). Mostra apenas um céu em gradiente e partículas com a
 * paleta do mundo escolhido, o suficiente para validar entrada e retorno.
 * Será substituído por heaven.js, oceano.js, se.js, party-anthem.js e
 * bring-me-to-life.js, que seguem o mesmo contrato de mundo.
 */

const SKY_VERTEX = /* glsl */ `
  varying vec3 vDirection;
  void main() {
    vDirection = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_FRAGMENT = /* glsl */ `
  uniform vec3 uDeep;
  uniform vec3 uMid;
  uniform vec3 uBright;
  varying vec3 vDirection;

  void main() {
    // faixa de luz no horizonte, escurecendo para cima e para baixo
    float horizon = 1.0 - smoothstep(0.0, 0.55, abs(vDirection.y + 0.05));
    vec3 col = uDeep * 0.8 + uMid * horizon * 0.55 + uBright * pow(horizon, 4.0) * 0.18;
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

export class PlaceholderWorld {
  constructor(world) {
    this.world = world;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(world.palette.deep);
    this.sky = null;
    this.particles = null;
  }

  async init({ quality, renderer }) {
    const { deep, mid, bright } = this.world.palette;

    this.sky = new THREE.Mesh(
      new THREE.SphereGeometry(90, 32, 16),
      new THREE.ShaderMaterial({
        vertexShader: SKY_VERTEX,
        fragmentShader: SKY_FRAGMENT,
        uniforms: {
          uDeep: { value: new THREE.Color(deep) },
          uMid: { value: new THREE.Color(mid) },
          uBright: { value: new THREE.Color(bright) },
        },
        side: THREE.BackSide,
        depthWrite: false,
      }),
    );
    this.scene.add(this.sky);

    const cool = hexToVec3(bright);
    const warm = hexToVec3(mid).lerp(cool, 0.45);
    this.particles = new SpaceParticles(quality.particleCount, { cool, warm });
    this.particles.setPixelRatio(renderer.getPixelRatio());
    this.scene.add(this.particles.points);
  }

  update({ elapsed }) {
    this.particles.update(elapsed);
  }

  resize({ pixelRatio }) {
    this.particles?.setPixelRatio(pixelRatio);
  }

  dispose() {
    if (this.sky) {
      this.scene.remove(this.sky);
      this.sky.geometry.dispose();
      this.sky.material.dispose();
      this.sky = null;
    }
    if (this.particles) {
      this.scene.remove(this.particles.points);
      this.particles.dispose();
      this.particles = null;
    }
  }
}
