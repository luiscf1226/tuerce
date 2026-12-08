// El cartel al entrar a un nivel (TU-62): el texto, de la historia, y cuánto se ve en cada paso.
import { describe, expect, it } from "vitest";
import { HISTORIA } from "../niveles/orden";
import {
  bajarParaNoTapar,
  TIEMPOS_CARTEL,
  TIEMPOS_CARTEL_CORTO,
  textoDelCartel,
  visibilidadDelCartel,
} from "./cartel-nivel";

describe("el texto del cartel", () => {
  it("número con ceros, nombre y lugar, como en el menú", () => {
    expect(textoDelCartel("calle")).toEqual({
      numero: "03",
      titulo: "La calle empedrada",
      lugar: "Comayagua, Honduras",
      linea: "03 · La calle empedrada · Comayagua, Honduras",
    });
    expect(textoDelCartel("medianoche")?.linea).toBe("16 · La medianoche · Amazonía, Brasil");
  });

  it("todos los de la historia tienen cartel; los de prueba no", () => {
    for (const n of HISTORIA) expect(textoDelCartel(n.clave)?.titulo).toBe(n.titulo);
    expect(textoDelCartel("prueba")).toBeNull();
    expect(textoDelCartel("piezas")).toBeNull();
  });
});

describe("cuánto se ve", () => {
  it("entra, se queda y se va solo", () => {
    const { entra, entero, seVa, fuera } = TIEMPOS_CARTEL;
    expect(visibilidadDelCartel(0)).toBe(0);
    expect(visibilidadDelCartel(entra)).toBe(0);
    expect(visibilidadDelCartel((entra + entero) / 2)).toBeCloseTo(0.5);
    expect(visibilidadDelCartel(entero)).toBe(1);
    expect(visibilidadDelCartel(seVa)).toBe(1);
    expect(visibilidadDelCartel((seVa + fuera) / 2)).toBeCloseTo(0.5);
    expect(visibilidadDelCartel(fuera)).toBe(0);
    expect(visibilidadDelCartel(10_000)).toBe(0);
  });

  it("sube sin saltos al entrar y baja sin saltos al irse", () => {
    let antes = 0;
    for (let p = 0; p <= TIEMPOS_CARTEL.entero; p++) {
      const v = visibilidadDelCartel(p);
      expect(v).toBeGreaterThanOrEqual(antes);
      expect(v - antes).toBeLessThan(0.1);
      antes = v;
    }
    for (let p = TIEMPOS_CARTEL.seVa; p <= TIEMPOS_CARTEL.fuera; p++) {
      const v = visibilidadDelCartel(p);
      expect(v).toBeLessThanOrEqual(antes);
      expect(antes - v).toBeLessThan(0.1);
      antes = v;
    }
  });

  it("dura unos cuatro segundos de juego", () => {
    expect(TIEMPOS_CARTEL.fuera / 60).toBeGreaterThan(4);
    expect(TIEMPOS_CARTEL.fuera / 60).toBeLessThan(6);
  });
});

describe("el cartel con menos movimiento (TU-60)", () => {
  it("aparece y se va casi de una", () => {
    const { entra, entero, seVa, fuera } = TIEMPOS_CARTEL_CORTO;
    expect(entero - entra).toBeLessThan((TIEMPOS_CARTEL.entero - TIEMPOS_CARTEL.entra) / 3);
    expect(fuera - seVa).toBeLessThan((TIEMPOS_CARTEL.fuera - TIEMPOS_CARTEL.seVa) / 3);
    expect(visibilidadDelCartel(entero, true)).toBe(1);
    expect(visibilidadDelCartel(fuera, true)).toBe(0);
    expect(visibilidadDelCartel(entero)).toBeLessThan(1);
  });
});

describe("no se encima con la hoja de la misión", () => {
  const caja = (left: number, top: number, right: number, bottom: number) => ({ left, top, right, bottom });
  // El Pixel 7 (412×915): el cartel arriba al centro caía sobre la hoja de la misión
  const hojaEnElTelefono = caja(10, 10, 346, 248);
  const cartelEnElTelefono = caja(16, 55, 396, 185);

  it("en el teléfono baja hasta quedar debajo de la hoja", () => {
    const bajar = bajarParaNoTapar(cartelEnElTelefono, [hojaEnElTelefono]);
    expect(bajar).toBe(248 + 12 - 55);
    expect(cartelEnElTelefono.top + bajar).toBeGreaterThanOrEqual(hojaEnElTelefono.bottom);
  });

  it("en la computadora (1280×720) la hoja queda a un lado y el cartel no se mueve", () => {
    expect(bajarParaNoTapar(caja(330, 43, 950, 210), [caja(16, 16, 316, 346)])).toBe(0);
  });

  it("si al bajar choca con otra cosa, baja también de esa", () => {
    const otra = caja(100, 250, 300, 300);
    const bajar = bajarParaNoTapar(cartelEnElTelefono, [hojaEnElTelefono, otra]);
    expect(cartelEnElTelefono.top + bajar).toBeGreaterThanOrEqual(300);
  });

  it("anda con las cajas del navegador, que tienen sus medidas en el prototipo (como DOMRect)", () => {
    class Rect {
      constructor(private readonly c: { left: number; top: number; right: number; bottom: number }) {}
      get left() {
        return this.c.left;
      }
      get top() {
        return this.c.top;
      }
      get right() {
        return this.c.right;
      }
      get bottom() {
        return this.c.bottom;
      }
    }
    expect({ ...new Rect(cartelEnElTelefono) }).not.toHaveProperty("top");
    expect(bajarParaNoTapar(new Rect(cartelEnElTelefono), [new Rect(hojaEnElTelefono)])).toBe(248 + 12 - 55);
  });

  it("sin nada en la pantalla no se mueve", () => {
    expect(bajarParaNoTapar(cartelEnElTelefono, [])).toBe(0);
  });
});
