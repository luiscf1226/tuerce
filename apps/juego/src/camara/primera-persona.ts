// Primera persona: cada jugador ve desde los ojos de su muñeco. En el mismo lugar la pantalla va partida al medio
// (el rojo a la izquierda, el turquesa a la derecha); en línea, cada uno ve solo lo suyo en toda la pantalla.
//
// Hace lo mismo que la cámara de los dos (`CamaraDeDos`), así las escenas eligen una u otra sin cambiar nada más:
// `seguir` en cada paso de físicas y `dibujar(alfa)` en cada cuadro, después de dibujar las mallas.
//
// La cámara va en la cabeza dibujada, un poco adelante (donde están los ojos), y mira hacia el rumbo del muñeco
// (no hacia donde quedó la cabeza de trapo, que se bambolea): girar se siente al instante. La altura se suaviza,
// así los pasos no sacuden la imagen. La cabeza propia (con sombrero y máscara) no se dibuja en la vista propia.
import * as THREE from "three";
import type { CamaraDeDos } from "./camara";
import "./primera-persona.css";
import { ENCUADRE } from "./encuadre";

export interface Ojo {
  /** El nodo de la cabeza en la malla del muñeco: ya interpolado cuando se dibuja. */
  readonly cabeza: THREE.Object3D;
  /** Hacia dónde quiere mirar el muñeco (rad, 0 hacia +z, positivo a la izquierda). */
  rumbo(): number;
}

export interface PrimeraPersona extends CamaraDeDos {
  /** Sube (+) o baja la mirada de un jugador, en radianes. */
  cabecear(jugador: 0 | 1, radianes: number): void;
  /** En línea: solo la vista de ese jugador, en toda la pantalla. `null`: los dos, con la pantalla partida. */
  solo(jugador: 0 | 1 | null): void;
  /** De dónde sale el rumbo de un jugador. En línea el invitado no simula: su rumbo viene de la foto más lo que
   * predice con sus propias entradas (red/sincronia.ts). */
  mirarCon(jugador: 0 | 1, rumbo: () => number): void;
  /** Muestra la mira solo mientras se juega (no en el menú ni en la pausa). */
  mostrarMira(jugando: boolean): void;
  /** De quién es el mouse: el jugador 1 en el mismo lugar; en línea, el propio. */
  readonly delRaton: 0 | 1;
}

/** Dónde quedan los ojos desde el centro de la cabeza, mirando al rumbo (m). */
const OJOS = { adelante: 0.17, arriba: 0.05 };
/** La mirada empieza un poco hacia abajo, para ver el suelo y las manos. */
const CABECEO_INICIAL = -0.2;
const CABECEO_MAXIMO = 1.35;
/** Ángulo vertical de la vista (grados). */
export const FOV_PRIMERA_PERSONA = 72;
/** Qué tan rápido la altura de la cámara sigue a la cabeza (1/s): bajo suaviza los pasos, alto no se atrasa. */
const SEGUIR_ALTURA = 14;
/** Si la cabeza salta más que esto entre dos cuadros (reaparecer, retomar), la cámara salta con ella (m). */
const SALTO = 1.5;
/** La capa de dibujo de la cabeza de cada muñeco: la cámara de ese jugador no la ve. */
export const CAPA_CABEZA = [27, 28] as const;

const PONER_CAPA = [
  (o: THREE.Object3D) => o.layers.set(CAPA_CABEZA[0]),
  (o: THREE.Object3D) => o.layers.set(CAPA_CABEZA[1]),
] as const;
const JUGADORES = [0, 1] as const;

/** La vuelta más corta de `antes` a `nuevo`: los rumbos de la red vienen entre -π y π, y al levantarse el muñeco
 * el suyo también; sin esto, cruzar de π a -π haría dar una vuelta entera a la cámara en un paso. */
export function rumboSeguido(antes: number, nuevo: number): number {
  const vuelta = 2 * Math.PI;
  const d = ((((nuevo - antes) % vuelta) + vuelta * 1.5) % vuelta) - Math.PI;
  return antes + d;
}

export function crearPrimeraPersona(ojosIniciales: readonly [Ojo, Ojo]): PrimeraPersona {
  const ojos: [Ojo, Ojo] = [ojosIniciales[0], ojosIniciales[1]];
  const camaras = [
    new THREE.PerspectiveCamera(FOV_PRIMERA_PERSONA, 16 / 9, 0.05, 400),
    new THREE.PerspectiveCamera(FOV_PRIMERA_PERSONA, 16 / 9, 0.05, 400),
  ] as const;
  camaras[0].layers.enable(CAPA_CABEZA[1]);
  camaras[1].layers.enable(CAPA_CABEZA[0]);
  for (const c of camaras) c.rotation.order = "YXZ";

  /** Lo de cada jugador: la mirada, el rumbo del paso anterior y del actual, y la altura suavizada de la cámara. */
  const estado = (o: Ojo) => ({
    cabeceo: CABECEO_INICIAL,
    antes: o.rumbo(),
    ahora: o.rumbo(),
    altura: undefined as number | undefined,
    ultima: new THREE.Vector3(),
  });
  const estados = [estado(ojos[0]), estado(ojos[1])] as const;
  let solo: 0 | 1 | null = null;
  /** Las capas de la cámara principal mientras muestra la vista del turquesa (en línea, el invitado). */
  let mascaraRoja: number | undefined;
  let antes = performance.now();

  const vistas = { partida: true, camaraB: camaras[1], normal: { x: 1, y: 0 }, costura: 1 };
  // La mira en el centro de cada vista: con la pantalla partida, el centro de cada mitad
  const miras =
    typeof document === "undefined"
      ? []
      : [0, 1].map(() => {
          const mira = document.body.appendChild(document.createElement("i"));
          mira.className = "mira";
          return mira;
        });
  let conMira = true;
  const ponerMiras = () => {
    const [a, b] = miras;
    if (a) {
      a.style.left = solo === null ? "25%" : "50%";
      a.hidden = !conMira;
    }
    if (b) {
      b.style.left = "75%";
      b.hidden = solo !== null || !conMira;
    }
  };
  ponerMiras();
  const cabeza = new THREE.Vector3();

  const ubicar = (j: 0 | 1, alfa: number, dt: number) => {
    const c = camaras[j];
    const e = estados[j];
    const rumbo = e.antes + (e.ahora - e.antes) * alfa;
    ojos[j].cabeza.traverse(PONER_CAPA[j]);
    cabeza.copy(ojos[j].cabeza.position);
    const salto = cabeza.distanceTo(e.ultima) > SALTO;
    e.ultima.copy(cabeza);
    e.altura =
      e.altura === undefined || salto
        ? cabeza.y
        : e.altura + (cabeza.y - e.altura) * (1 - Math.exp(-SEGUIR_ALTURA * dt));
    c.position.set(
      cabeza.x + Math.sin(rumbo) * OJOS.adelante,
      e.altura + OJOS.arriba,
      cabeza.z + Math.cos(rumbo) * OJOS.adelante,
    );
    // La cámara mira hacia su -z: girada medio círculo más el rumbo queda mirando al frente del muñeco
    c.rotation.set(e.cabeceo, rumbo + Math.PI, 0);
  };

  return {
    camara: camaras[0],
    vistas,
    distancia: ENCUADRE.cerca,
    get partida() {
      return solo === null;
    },
    get delRaton() {
      return solo ?? 0;
    },
    cabecear(jugador, radianes) {
      const e = estados[jugador];
      e.cabeceo = Math.max(-CABECEO_MAXIMO, Math.min(CABECEO_MAXIMO, e.cabeceo + radianes));
    },
    solo(jugador) {
      solo = jugador;
      ponerMiras();
    },
    mostrarMira(jugando) {
      if (jugando === conMira) return;
      conMira = jugando;
      ponerMiras();
    },
    mirarCon(jugador, rumbo) {
      ojos[jugador] = { cabeza: ojos[jugador].cabeza, rumbo };
    },
    seguir() {
      for (const j of JUGADORES) {
        estados[j].antes = estados[j].ahora;
        estados[j].ahora = rumboSeguido(estados[j].ahora, ojos[j].rumbo());
      }
    },
    dibujar(alfa) {
      const ahora = performance.now();
      const dt = Math.min(Math.max((ahora - antes) / 1000, 0), 0.1);
      antes = ahora;
      const [a, b] = camaras;
      const aspecto = a.aspect;
      vistas.partida = solo === null;
      // La cámara principal vuelve a sus capas (las del rojo) si dejó de mostrar al turquesa
      if (solo !== 1 && mascaraRoja !== undefined) {
        a.layers.mask = mascaraRoja;
        mascaraRoja = undefined;
      }
      if (solo === null) {
        // Cada mitad muestra el centro de su cámara: la vista se corre un cuarto de pantalla hacia su lado
        ubicar(0, alfa, dt);
        ubicar(1, alfa, dt);
        const alto = 1000;
        const ancho = alto * aspecto;
        b.aspect = aspecto;
        a.setViewOffset(ancho, alto, ancho / 4, 0, ancho, alto);
        b.setViewOffset(ancho, alto, -ancho / 4, 0, ancho, alto);
        return;
      }
      // En línea: la vista propia en la cámara principal, sin partir
      const propia = camaras[solo];
      ubicar(solo, alfa, dt);
      if (solo === 1) {
        a.position.copy(propia.position);
        a.rotation.copy(propia.rotation);
        mascaraRoja ??= a.layers.mask;
        a.layers.mask = propia.layers.mask;
      }
      a.clearViewOffset();
    },
  };
}
