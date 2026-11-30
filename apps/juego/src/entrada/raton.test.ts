// El mouse en primera persona: cuánto `girar` pide un movimiento, con el tope del muñeco.
import { describe, expect, it } from "vitest";
import { PASO } from "../motor/bucle";
import { AJUSTES } from "../muneco/ajustes";
import { girarParaRadianes } from "./raton";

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
