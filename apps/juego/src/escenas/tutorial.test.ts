// El tutorial: las lecciones se cumplen jugando de verdad (entrada fija, físicas deterministas de Rapier).
import { describe, expect, it } from "vitest";
import { crearMundo } from "../motor/fisica";
import { crearEscenaTutorial, PINOS } from "./tutorial";

async function tutorial(direccion: string) {
  const { rapier, mundo } = await crearMundo();
  return crearEscenaTutorial(rapier, mundo, new URLSearchParams(direccion));
}

describe("el tutorial", () => {
  it("se arma con las seis lecciones y empieza por caminar", async () => {
    const t = await tutorial("j1=&j2=");
    for (let i = 0; i < 10; i++) t.pasar();
    t.dibujar(0.5);
    expect(t.nombre).toBe("tutorial");
    expect(t.tablero.objetivos.map((o) => o.id)).toEqual([
      "caminar",
      "saltar",
      "agarrar",
      "cacao",
      "cantaro",
      "festejar",
    ]);
    expect(t.tablero.actual).toBe(0);
  });

  it("quietos no se cumple nada", async () => {
    const t = await tutorial("j1=&j2=");
    for (let i = 0; i < 3 * 60; i++) t.pasar();
    expect(t.tablero.actual).toBe(0);
    expect(t.tablero.medida(0).cuenta).toBe(0);
  });

  it("caminando los dos, pasan a saltar; si camina uno solo, va uno de dos", async () => {
    const dos = await tutorial("j1=andar:1&j2=andar:1");
    for (let i = 0; i < 3 * 60; i++) dos.pasar();
    expect(dos.tablero.actual).toBe(1);

    const uno = await tutorial("j1=andar:1&j2=");
    for (let i = 0; i < 3 * 60; i++) uno.pasar();
    expect(uno.tablero.actual).toBe(0);
    expect(uno.tablero.medida(0).cuenta).toBe(1);
  });

  it("saltando los dos, pasan a agarrar", async () => {
    const t = await tutorial("leccion=2&j1=saltar@20&j2=saltar@30");
    for (let i = 0; i < 90; i++) t.pasar();
    expect(t.tablero.actual).toBe(2);
  });

  it("entre los dos llevan el cántaro del tocón al círculo de piedras", async () => {
    const t = await tutorial("leccion=5&j1=andar:0.6,izq&j2=andar:0.6,der");
    let llego = -1;
    for (let i = 0; i < 10 * 60 && llego < 0; i++) {
      t.pasar();
      if (t.tablero.actual > 4) llego = i;
    }
    expect(llego, "el cántaro no llegó al círculo").toBeGreaterThan(0);
  });

  it("con un gesto cada uno, terminan", async () => {
    const t = await tutorial("leccion=6&j1=gesto:festejar&j2=gesto:saludar");
    for (let i = 0; i < 10; i++) t.pasar();
    expect(t.tablero.terminado).toBe(true);
  });

  it("bug 4: los troncos de los pinos son sólidos (antes se atravesaban y la cámara quedaba adentro)", async () => {
    const { rapier, mundo } = await crearMundo();
    crearEscenaTutorial(rapier, mundo, new URLSearchParams("j1=&j2="));
    mundo.step();
    for (const [x, z, radio] of PINOS) {
      // Un rayo a la altura de la cabeza, desde 2 m al lado del pino hacia su centro
      const rayo = new rapier.Ray({ x: x - 2, y: 1.2, z }, { x: 1, y: 0, z: 0 });
      const golpe = mundo.castRay(rayo, 2, true);
      expect(golpe, `el pino de (${x}, ${z})`).not.toBeNull();
      expect(golpe?.timeOfImpact ?? 0).toBeCloseTo(2 - radio, 2);
    }
  });

  it("bug 4: caminando derecho contra el primer pino, el rojo se queda afuera del tronco", async () => {
    // El rojo sale de (0, 0.5) mirando a +x; el pino de (-4.6, -2.8) queda atrás a la izquierda: se lo pone de
    // frente con la salida y se camina 4 s contra él
    const t = await tutorial("j1=andar:1&j2=");
    const [x, z, radio] = PINOS[0] ?? [0, 0, 0];
    const rojo = t.munecos[0];
    const pelvis = rojo.partes.pelvis;
    const p = pelvis.translation();
    const rumbo = Math.atan2(x - p.x, z - p.z);
    let cerca = Number.POSITIVE_INFINITY;
    for (let i = 0; i < 8 * 60; i++) {
      rojo.orientar(rumbo);
      t.pasar();
      const c = rojo.partes.cabeza.translation();
      cerca = Math.min(cerca, Math.hypot(c.x - x, c.z - z));
    }
    // Llega hasta el tronco, pero la cabeza nunca entra en él
    expect(cerca).toBeLessThan(radio + 0.4);
    expect(cerca).toBeGreaterThan(radio);
  });
});
