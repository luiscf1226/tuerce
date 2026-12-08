// El mouse en primera persona: cuánto `girar` pide un movimiento, con el tope del muñeco.
import { describe, expect, it } from "vitest";
import { PASO } from "../motor/bucle";
import { AJUSTES } from "../muneco/ajustes";
import { AVISO_SEGUNDOS, crearReglaDelAviso, girarParaRadianes } from "./raton";

describe("girar con el mouse", () => {
  it("el giro pedido es el que da el muñeco en un paso", () => {
    const radianes = 0.02;
    expect(girarParaRadianes(radianes) * AJUSTES.andar.giro * PASO).toBeCloseTo(radianes, 9);
    expect(girarParaRadianes(-radianes)).toBeCloseTo(-girarParaRadianes(radianes), 9);
  });

  it("un tirón grande no pasa del tope, pero sí de lo que giran las teclas", () => {
    expect(girarParaRadianes(5)).toBe(AJUSTES.andar.giroMaximo);
    expect(girarParaRadianes(-5)).toBe(-AJUSTES.andar.giroMaximo);
    expect(AJUSTES.andar.giroMaximo).toBeGreaterThan(1);
  });
});

describe("el aviso del mouse", () => {
  /** Corre la regla `segundos` a 60 cuadros por segundo y dice si al final se ve. */
  const correr = (regla: ReturnType<typeof crearReglaDelAviso>, segundos: number, desde = 0, atrapado = false) => {
    let ve = false;
    for (let t = desde; t <= desde + segundos * 1000; t += 1000 / 60) ve = regla.ver("jugando", atrapado, t);
    return ve;
  };

  it("se ve al empezar a jugar y se va solo, aunque nadie haga clic", () => {
    const regla = crearReglaDelAviso();
    expect(correr(regla, 1)).toBe(true);
    expect(correr(regla, AVISO_SEGUNDOS, 1000)).toBe(false);
    // Y no vuelve: en el tutorial seguía en el centro de la pantalla en la sexta lección
    expect(correr(regla, 120, 20_000)).toBe(false);
  });

  it("no cuenta el tiempo en el menú o la pausa", () => {
    const regla = crearReglaDelAviso();
    expect(correr(regla, 2)).toBe(true);
    for (let t = 2000; t < 60_000; t += 100) expect(regla.ver("quieto", false, t)).toBe(false);
    expect(correr(regla, 1, 60_000)).toBe(true);
  });

  it("una vez atrapado el mouse ya no vuelve", () => {
    const regla = crearReglaDelAviso();
    expect(correr(regla, 1)).toBe(true);
    expect(regla.ver("jugando", true, 1100)).toBe(false);
    // Esc lo suelta (y pausa); al seguir jugando el aviso no aparece de nuevo
    expect(correr(regla, 1, 2000)).toBe(false);
  });

  it("un cuadro trabado (pestaña escondida) no se come el aviso de una", () => {
    const regla = crearReglaDelAviso();
    regla.ver("jugando", false, 0);
    expect(regla.ver("jugando", false, 30_000)).toBe(true);
  });
});
