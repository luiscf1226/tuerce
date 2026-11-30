// El mouse en primera persona: un clic en el juego lo atrapa (pointer lock) y desde ahí moverlo gira al muñeco y
// sube o baja la mirada; el botón izquierdo alza el brazo izquierdo y el derecho, el derecho. Esc lo suelta y pausa.
// Lo maneja el jugador 1 en el mismo lugar y el jugador propio en línea (ver `crearControles`).

import { PASO } from "../motor/bucle";
import { AJUSTES } from "../muneco/ajustes";

/** Radianes que gira por cada píxel de mouse. */
export const SENSIBILIDAD = 0.0022;

export interface LoQueDiceElRaton {
  /** El `girar` que pide este paso (puede pasar de 1: el mouse gira más rápido que las teclas). */
  girar: number;
  brazoIzquierdo: boolean;
  brazoDerecho: boolean;
}

/** Qué hace el mouse en este cuadro: nada (sin primera persona), quieto (menú, pausa, panel) o jugando. */
export type UsoDelRaton = "apagado" | "quieto" | "jugando";

export interface Raton {
  /** Si el mouse está atrapado en el juego. */
  readonly atrapado: boolean;
  /** Lo que pide en este paso de físicas: se lleva el giro juntado desde el paso anterior. */
  leer(): LoQueDiceElRaton;
  /** Cuánto subió (+) o bajó la mirada desde la última vez, en radianes. */
  cabeceo(): number;
  /** En cada cuadro: si se puede atrapar. Fuera de «jugando» lo suelta y no muestra el aviso. */
  usar(uso: UsoDelRaton): void;
  /** Si el jugador soltó el mouse con Esc desde la última vez que se preguntó: el navegador se queda con esa tecla
   * para soltarlo, así que esto es la pausa. */
  pedirPausa(): boolean;
}

/** El `girar` de un paso que gira `radianes` (positivo a la izquierda), sin pasar del tope del muñeco. */
export function girarParaRadianes(radianes: number): number {
  const girar = radianes / (AJUSTES.andar.giro * PASO);
  return Math.max(-AJUSTES.andar.giroMaximo, Math.min(AJUSTES.andar.giroMaximo, girar));
}

export function crearRaton(documento: Document = document): Raton {
  let dx = 0;
  let dy = 0;
  const botones = { izquierdo: false, derecho: false };
  let uso: UsoDelRaton = "apagado";
  /** Si lo soltamos nosotros (al pausar): eso no es pedir pausa. */
  let soltando = false;
  let pausaPedida = false;
  const atrapado = () => documento.pointerLockElement instanceof HTMLCanvasElement;
  const aviso = documento.body.appendChild(documento.createElement("div"));
  aviso.className = "raton-aviso oculto";
  aviso.textContent = "Haz clic para mirar con el mouse · clic izquierdo y derecho: los brazos · Esc lo suelta";

  documento.addEventListener("click", (e) => {
    if (uso !== "jugando" || !(e.target instanceof HTMLCanvasElement) || atrapado()) return;
    // Algunos navegadores devuelven una promesa que falla si se pide muy seguido: no importa
    void Promise.resolve(e.target.requestPointerLock()).catch(() => {});
  });
  documento.addEventListener("pointerlockchange", () => {
    if (atrapado()) return;
    botones.izquierdo = false;
    botones.derecho = false;
    if (uso === "jugando" && !soltando) pausaPedida = true;
    soltando = false;
  });
  documento.addEventListener("mousemove", (e) => {
    if (!atrapado()) return;
    dx += e.movementX;
    dy += e.movementY;
  });
  const boton = (e: MouseEvent, apretado: boolean) => {
    if (!atrapado()) return;
    if (e.button === 0) botones.izquierdo = apretado;
    if (e.button === 2) botones.derecho = apretado;
  };
  documento.addEventListener("mousedown", (e) => boton(e, true));
  documento.addEventListener("mouseup", (e) => boton(e, false));
  documento.addEventListener("contextmenu", (e) => {
    if (atrapado()) e.preventDefault();
  });

  return {
    get atrapado() {
      return atrapado();
    },
    leer() {
      // Mouse a la derecha gira a la derecha: `girar` negativo
      const girar = uso === "jugando" ? girarParaRadianes(-dx * SENSIBILIDAD) : 0;
      dx = 0;
      if (uso !== "jugando") return { girar, brazoIzquierdo: false, brazoDerecho: false };
      return { girar, brazoIzquierdo: botones.izquierdo, brazoDerecho: botones.derecho };
    },
    cabeceo() {
      const radianes = uso === "jugando" ? -dy * SENSIBILIDAD : 0;
      dy = 0;
      return radianes;
    },
    usar(nuevo) {
      uso = nuevo;
      if (uso !== "jugando" && atrapado()) {
        soltando = true;
        documento.exitPointerLock();
      }
      aviso.classList.toggle("oculto", uso !== "jugando" || atrapado());
    },
    pedirPausa() {
      const pedida = pausaPedida;
      pausaPedida = false;
      return pedida;
    },
  };
}
