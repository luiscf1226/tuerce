// La medida que usan las pruebas de la cámara: cuánto de la vista tapa algo pegado a ella.
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { vistaTapada } from "./tapado";

function camaraEn(z: number) {
  const camara = new THREE.PerspectiveCamera(72, 1, 0.05, 100);
  camara.position.set(0, 1, z);
  camara.lookAt(0, 1, z - 1);
  return camara;
}
const pared = (material: THREE.Material = new THREE.MeshBasicMaterial()) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), material);
  m.position.set(0, 1, 0);
  return m;
};

describe("la vista tapada", () => {
  it("una pared a 10 cm la tapa entera; a 2 m, nada", () => {
    const escena = new THREE.Scene().add(pared());
    expect(vistaTapada(escena, camaraEn(0.1))).toBe(1);
    expect(vistaTapada(escena, camaraEn(2))).toBe(0);
  });

  it("un velo transparente (la cortina de niebla del fundido) no tapa", () => {
    const velo = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.3 });
    expect(vistaTapada(new THREE.Scene().add(pared(velo)), camaraEn(0.1))).toBe(0);
  });

  it("lo que la cámara no dibuja (otra capa, escondido) no tapa", () => {
    const otraCapa = pared();
    otraCapa.layers.set(27);
    expect(vistaTapada(new THREE.Scene().add(otraCapa), camaraEn(0.1))).toBe(0);
    const escondida = pared();
    escondida.visible = false;
    expect(vistaTapada(new THREE.Scene().add(escondida), camaraEn(0.1))).toBe(0);
  });

  it("una columna a un lado tapa solo su parte", () => {
    const columna = new THREE.Mesh(new THREE.BoxGeometry(0.2, 4, 0.2), new THREE.MeshBasicMaterial());
    columna.position.set(0.15, 1, -0.05);
    const parte = vistaTapada(new THREE.Scene().add(columna), camaraEn(0.15));
    expect(parte).toBeGreaterThan(0.2);
    expect(parte).toBeLessThan(0.8);
  });
});
