// Los ojos de la primera persona no se meten en las cosas (bug 4 del PR #82: la cámara entraba en el portón del patio
// y en los troncos del tutorial; bug 6: al despertar en el montón de trapos se veía solo el tejido).
//
// La regla: entre los ojos y cualquier superficie sólida quedan al menos `DESPEJE.distancia` metros. Si la cabeza
// está pegada a una pared, a un tronco o al suelo, los ojos se corren hacia afuera (la cabeza propia no se dibuja en
// la vista propia, así que no se nota que los ojos quedan detrás o al lado de ella). Así lo que se ve de cerca es la
// pared entera, no la textura pegada a la cara.
//
// Las preguntas al mundo (`EspacioDeLosOjos`) las responde Rapier (`espacioDeLosOjos`, en despejado.ts); aquí solo
// está la cuenta, así se prueba con cualquier mundo.
import type { Punto } from "./camara";

/** Lo que los ojos le preguntan al mundo de físicas: solo lo sólido, sin los muñecos ni las zonas. */
export interface EspacioDeLosOjos {
  /** Cuánto se puede avanzar desde `desde` hacia `hacia` (de largo 1), hasta `largo`, sin cruzar nada sólido. */
  libre(desde: Punto, hacia: Punto, largo: number): number;
  /** El punto de la superficie sólida más cercana a `p` (si hay algo a menos de `hasta`) y si `p` quedó adentro. */
  cercano(p: Punto, hasta: number): { x: number; y: number; z: number; adentro: boolean } | null;
}

export const DESPEJE = {
  /** Lo menos que queda entre los ojos y una superficie (m). Las pruebas cuentan como «tapado» lo de 0.3 m o menos. */
  distancia: 0.34,
  /** Lo más que los ojos se separan de donde querían ir (m): más lejos ya no es mirar desde el muñeco. */
  lejos: 0.5,
  /** Cuántas veces se empuja (en un rincón, la primera pared empuja hacia la segunda). */
  empujes: 3,
  /** Lo que se deja entre los ojos y lo que corta el camino (m). */
  piel: 0.03,
};

type Vec = { x: number; y: number; z: number };
const restar = (a: Vec, b: Vec) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const largo = (v: Vec) => Math.hypot(v.x, v.y, v.z);
const escalar = (v: Vec, k: number) => ({ x: v.x * k, y: v.y * k, z: v.z * k });
const sumar = (a: Vec, b: Vec) => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });

/** Lleva `p` hacia `hasta` lo más que se pueda sin cruzar nada sólido. */
export function sinCruzar(espacio: EspacioDeLosOjos, p: Vec, hasta: Vec): Vec {
  const d = restar(hasta, p);
  const l = largo(d);
  if (l < 1e-6) return p;
  const dir = escalar(d, 1 / l);
  const libre = espacio.libre(p, dir, l + DESPEJE.piel);
  return libre >= l + DESPEJE.piel ? hasta : sumar(p, escalar(dir, Math.max(0, libre - DESPEJE.piel)));
}

/**
 * Dónde van los ojos: lo más cerca posible de `quiere` (adelante de la cabeza), sin cruzar una pared desde la
 * `cabeza` y con al menos `DESPEJE.distancia` libres alrededor. Si no hay cómo (adentro de algo), en la cabeza.
 */
export function despejarOjos(espacio: EspacioDeLosOjos, cabeza: Punto, quiere: Punto): Vec {
  // De la cabeza a los ojos no se cruza nada: si no, se vería la pared por dentro
  let ojos = sinCruzar(espacio, cabeza, quiere);
  for (let i = 0; i < DESPEJE.empujes; i++) {
    const c = espacio.cercano(ojos, DESPEJE.distancia);
    if (!c) break;
    if (c.adentro) return { x: cabeza.x, y: cabeza.y, z: cabeza.z };
    const fuera = restar(ojos, c);
    const d = largo(fuera);
    if (d >= DESPEJE.distancia || d < 1e-6) break;
    // Hacia afuera de la superficie, hasta la distancia, sin meterse en otra cosa en el camino
    ojos = sinCruzar(espacio, ojos, sumar(ojos, escalar(fuera, (DESPEJE.distancia - d) / d)));
  }
  // No tan lejos del muñeco: si hay que irse más, hasta ahí (y de nuevo sin cruzar nada desde la cabeza)
  const corrido = restar(ojos, quiere);
  const l = largo(corrido);
  if (l > DESPEJE.lejos) ojos = sinCruzar(espacio, cabeza, sumar(quiere, escalar(corrido, DESPEJE.lejos / l)));
  return ojos;
}
