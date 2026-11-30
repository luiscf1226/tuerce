// La primera persona con cabezas de mentira: dónde queda cada cámara, hacia dónde mira, cómo se parte la pantalla y
// que nadie se vea la cabeza propia.
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { CAPA_CABEZA, crearPrimeraPersona, type Ojo, rumboSeguido } from "./primera-persona";

function ojo(x: number, z: number, rumbo: number): Ojo & { cabeza: THREE.Object3D; girar(r: number): void } {
  const cabeza = new THREE.Object3D();
  cabeza.position.set(x, 1.2, z);
  cabeza.add(new THREE.Mesh(new THREE.SphereGeometry(0.23)));
  let r = rumbo;
  return {
    cabeza,
    rumbo: () => r,
    girar(nuevo) {
      r = nuevo;
    },
  };
}

/** `seguir` pide dónde están los dos (como la cámara de los dos), pero la primera persona lee sus ojos. */
const QUIETO = { x: 0, y: 0, z: 0 };
const adelanteDe = (c: THREE.Camera) => c.getWorldDirection(new THREE.Vector3());

describe("primera persona", () => {
  it("cada cámara va en los ojos de su muñeco y mira hacia su rumbo", () => {
    const rojo = ojo(0, 0, 0);
    const turquesa = ojo(3, 1, Math.PI / 2);
    const pp = crearPrimeraPersona([rojo, turquesa]);
    pp.seguir(QUIETO, QUIETO);
    pp.dibujar(1);
    pp.camara.updateMatrixWorld();
    pp.vistas.camaraB.updateMatrixWorld();
    // El rojo mira hacia +z; la cámara queda adelante de su cabeza, a la altura de los ojos
    expect(pp.camara.position.z).toBeGreaterThan(0.1);
    expect(pp.camara.position.y).toBeGreaterThan(1.2);
    expect(adelanteDe(pp.camara).z).toBeGreaterThan(0.9);
    // El turquesa mira hacia +x
    expect(pp.vistas.camaraB.position.x).toBeGreaterThan(3.1);
    expect(adelanteDe(pp.vistas.camaraB).x).toBeGreaterThan(0.9);
  });

  it("girar el muñeco gira la cámara en el mismo paso", () => {
    const rojo = ojo(0, 0, 0);
    const pp = crearPrimeraPersona([rojo, ojo(2, 0, 0)]);
    pp.seguir(QUIETO, QUIETO);
    rojo.girar(-Math.PI / 2);
    pp.seguir(QUIETO, QUIETO);
    pp.dibujar(1);
    pp.camara.updateMatrixWorld();
    // Rumbo negativo es a la derecha: mirando hacia -x
    expect(adelanteDe(pp.camara).x).toBeLessThan(-0.9);
  });

  it("la mirada sube y baja con tope, sin dar la vuelta", () => {
    const pp = crearPrimeraPersona([ojo(0, 0, 0), ojo(2, 0, 0)]);
    pp.cabecear(0, 10);
    pp.dibujar(1);
    pp.camara.updateMatrixWorld();
    const arriba = adelanteDe(pp.camara);
    expect(arriba.y).toBeGreaterThan(0.9);
    expect(arriba.z).toBeGreaterThan(0);
  });

  it("en el mismo lugar la pantalla va partida al medio; en línea, solo la vista propia", () => {
    const pp = crearPrimeraPersona([ojo(0, 0, 0), ojo(2, 0, Math.PI)]);
    pp.dibujar(1);
    expect(pp.partida).toBe(true);
    expect(pp.vistas.partida).toBe(true);
    expect(pp.vistas.normal).toEqual({ x: 1, y: 0 });
    // Cada cámara corre su vista un cuarto de pantalla hacia su lado, para que su centro quede en su mitad
    expect(pp.camara.view?.offsetX).toBeGreaterThan(0);
    expect(pp.vistas.camaraB.view?.offsetX).toBeLessThan(0);

    pp.solo(1);
    pp.dibujar(1);
    pp.camara.updateMatrixWorld();
    expect(pp.partida).toBe(false);
    expect(pp.vistas.partida).toBe(false);
    expect(pp.delRaton).toBe(1);
    expect(pp.camara.view?.enabled ?? false).toBe(false);
    // La cámara principal muestra lo que ve el turquesa: mirando hacia -z
    expect(adelanteDe(pp.camara).z).toBeLessThan(-0.9);
  });

  it("nadie se ve la cabeza propia, pero sí la del otro", () => {
    const rojo = ojo(0, 0, 0);
    const turquesa = ojo(2, 0, 0);
    const pp = crearPrimeraPersona([rojo, turquesa]);
    pp.dibujar(1);
    const [cabezaRoja] = rojo.cabeza.children;
    const [cabezaTurquesa] = turquesa.cabeza.children;
    expect(cabezaRoja?.layers.test(pp.camara.layers)).toBe(false);
    expect(cabezaTurquesa?.layers.test(pp.camara.layers)).toBe(true);
    expect(cabezaTurquesa?.layers.test(pp.vistas.camaraB.layers)).toBe(false);
    expect(cabezaRoja?.layers.test(pp.vistas.camaraB.layers)).toBe(true);
    expect(CAPA_CABEZA[0]).not.toBe(CAPA_CABEZA[1]);
  });

  it("en línea el rumbo puede venir de otro lado (la predicción del invitado)", () => {
    const pp = crearPrimeraPersona([ojo(0, 0, 0), ojo(2, 0, 0)]);
    pp.solo(1);
    pp.mirarCon(1, () => Math.PI / 2);
    pp.seguir(QUIETO, QUIETO);
    pp.seguir(QUIETO, QUIETO);
    pp.dibujar(1);
    pp.camara.updateMatrixWorld();
    expect(adelanteDe(pp.camara).x).toBeGreaterThan(0.9);
  });

  it("cruzar de π a -π (la red, levantarse) no hace dar la vuelta entera a la cámara", () => {
    const rojo = ojo(0, 0, 3.1);
    const pp = crearPrimeraPersona([rojo, ojo(2, 0, 0)]);
    pp.seguir(QUIETO, QUIETO);
    rojo.girar(-3.1);
    pp.seguir(QUIETO, QUIETO);
    // A mitad del paso sigue mirando hacia -z (rumbo π), no hacia +z (rumbo 0)
    pp.dibujar(0.5);
    pp.camara.updateMatrixWorld();
    expect(adelanteDe(pp.camara).z).toBeLessThan(-0.95);
    expect(rumboSeguido(3.1, -3.1)).toBeCloseTo(2 * Math.PI - 3.1, 9);
    expect(rumboSeguido(-3.1, 3.1)).toBeCloseTo(-(2 * Math.PI - 3.1), 9);
    expect(rumboSeguido(7, 0.7)).toBeCloseTo(7 + (0.7 + 2 * Math.PI - 7), 9);
  });

  it("al dejar la vista del turquesa, la cámara principal vuelve a ver como el rojo", () => {
    const rojo = ojo(0, 0, 0);
    const turquesa = ojo(2, 0, 0);
    const pp = crearPrimeraPersona([rojo, turquesa]);
    pp.solo(1);
    pp.dibujar(1);
    pp.solo(null);
    pp.dibujar(1);
    const [cabezaRoja] = rojo.cabeza.children;
    const [cabezaTurquesa] = turquesa.cabeza.children;
    expect(cabezaRoja?.layers.test(pp.camara.layers)).toBe(false);
    expect(cabezaTurquesa?.layers.test(pp.camara.layers)).toBe(true);
  });
});
