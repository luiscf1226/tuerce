// La entrada de los dos jugadores en el mismo lugar: teclado compartido, dos mandos, o teclado y un mando.
//
//   Jugador 1 (pañuelo rojo)      W/S camina · A/D gira · Espacio salta · Q/E brazo izquierdo/derecho
//                                 Z señala · X + dirección hace un gesto
//   Jugador 2 (pañuelo turquesa)  ↑/↓ camina · ←/→ gira · Enter salta · ,/. (o 1/3 del teclado numérico) brazos
//                                 / (o 7 del numérico) señala · Shift derecho (o 9 del numérico) + dirección: gesto
//   Los dos                       Esc o P pausa
//   Mando (mapeo estándar)        palanca izquierda o cruceta camina y gira · A/Cruz salta · LB/LT brazo
//                                 izquierdo · RB/RT brazo derecho · Back/Select cambia de jugador · Y/Triángulo
//                                 señala · X/Cuadrado + dirección: gesto · Start/Options pausa
//
// Gestos (TU-15): con la tecla de gesto apretada, la dirección elige el gesto en lugar de caminar: adelante festeja,
// atrás se encoge de hombros, izquierda saluda y derecha llama («vení»).
//
// Las teclas se leen por `KeyboardEvent.code` (la tecla física), así que dan lo mismo en un teclado en español,
// latinoamericano o inglés. El Control derecho no se usa para saltar: con el jugador 1 apretando W, Ctrl+W cierra
// la pestaña y el navegador no deja impedirlo.
//
// Mandos: el primero que aprieta un botón se suma y va al jugador 2 (el 1 sigue en el teclado); el segundo va al
// jugador 1. Back/Select pasa ese mando al otro jugador (si el otro tenía mando, se lo cambian). Si un mando se
// desconecta, su jugador vuelve al teclado. El teclado de cada jugador sigue andando aunque tenga mando.
//
// `leer()` se llama una vez por paso de físicas: ahí se leen los mandos y las teclas apretadas, así cada paso ve una
// sola entrada. Los eventos del teclado solo anotan qué teclas están apretadas.
//
// Parámetros de la dirección para capturas que salen siempre igual (con `congelar=N`); fijan la entrada de los dos
// jugadores y apagan teclado y mandos:
//   &j1=andar:1,girar:0.2,saltar:1   entrada fija del jugador 1 (claves: andar, girar, saltar, izq, der, senalar,
//                                    pausa y gesto:saludar|llamar|festejar|encoger)
//   &j1=saltar@30,der@60             un botón con `@N` se aprieta recién desde el paso N (el salto pide apretar,
//                                    no mantener: apretado desde el paso 0 no salta nunca)
//   &j2=andar:0.8                    entrada fija del jugador 2
//   &andar=…&girar=…                 lo de siempre: entrada fija del jugador 1 (si no hay `j1`)
// El jugador que no aparece se queda quieto.
import { AJUSTES } from "../muneco/ajustes";
import { crearRaton, type Raton } from "./raton";
import { crearTactil, hayPantallaTactil, type Tactil } from "./tactil";
import { parametrosDeLaDireccion } from "./teclado";

/** Lo que pide cada jugador en un paso. Sirve tal cual como `EntradaMuneco`. */
export interface EntradaJugador {
  /** Hacia adelante (1) o hacia atrás (-1). */
  avanzar: number;
  /** Girar a la izquierda (1) o a la derecha (-1). */
  girar: number;
  saltar: boolean;
  /** Levantar el brazo izquierdo (para agarrar). */
  brazoIzquierdo: boolean;
  brazoDerecho: boolean;
  /** Pausa (TU-15): Esc, P o Start. Cualquiera de los dos la pide. */
  pausa: boolean;
  /** Señalar hacia adelante (TU-15). */
  senalar: boolean;
  /** El gesto que pide (tecla de gesto + dirección), o `null`. Mientras hay gesto, los ejes quedan en 0. */
  gesto: Gesto | null;
}

/** Los gestos rápidos para entenderse sin hablar (TU-15). */
export type Gesto = "saludar" | "llamar" | "festejar" | "encoger";
export const GESTOS: readonly Gesto[] = ["saludar", "llamar", "festejar", "encoger"];

/** Qué gesto elige una dirección: adelante festeja, atrás se encoge, izquierda saluda y derecha llama. Sin
 * dirección, ninguno. */
export function gestoDeDireccion(avanzar: number, girar: number): Gesto | null {
  if (Math.max(Math.abs(avanzar), Math.abs(girar)) < 0.5) return null;
  if (Math.abs(avanzar) >= Math.abs(girar)) return avanzar > 0 ? "festejar" : "encoger";
  return girar > 0 ? "saludar" : "llamar";
}

export type Jugador = 0 | 1;
export const JUGADORES: readonly Jugador[] = [0, 1];

export function entradaQuieta(): EntradaJugador {
  return {
    avanzar: 0,
    girar: 0,
    saltar: false,
    brazoIzquierdo: false,
    brazoDerecho: false,
    pausa: false,
    senalar: false,
    gesto: null,
  };
}

// ── Teclado ────────────────────────────────────────────────────────────────────────────────────────────────

export type Accion = "adelante" | "atras" | "izquierda" | "derecha" | "saltar" | "brazoIzquierdo" | "brazoDerecho";

/** Qué hace cada tecla (por `KeyboardEvent.code`) para cada jugador. Ninguna tecla está en los dos. */
export const TECLAS: readonly [Readonly<Record<string, Accion>>, Readonly<Record<string, Accion>>] = [
  {
    KeyW: "adelante",
    KeyS: "atras",
    KeyA: "izquierda",
    KeyD: "derecha",
    Space: "saltar",
    KeyQ: "brazoIzquierdo",
    KeyE: "brazoDerecho",
  },
  {
    ArrowUp: "adelante",
    ArrowDown: "atras",
    ArrowLeft: "izquierda",
    ArrowRight: "derecha",
    Enter: "saltar",
    NumpadEnter: "saltar",
    Numpad0: "saltar",
    Comma: "brazoIzquierdo",
    Period: "brazoDerecho",
    Numpad1: "brazoIzquierdo",
    Numpad3: "brazoDerecho",
  },
];

/** Señalar y gestos de cada jugador (TU-15), aparte de `TECLAS` para no cambiar su contrato. */
export type Sena = "senalar" | "gesto";
export const TECLAS_SENAS: readonly [Readonly<Record<string, Sena>>, Readonly<Record<string, Sena>>] = [
  { KeyZ: "senalar", KeyX: "gesto" },
  { Slash: "senalar", ShiftRight: "gesto", Numpad7: "senalar", Numpad9: "gesto" },
];
/** Las teclas de pausa: valen para los dos. */
export const TECLAS_PAUSA: readonly string[] = ["Escape", "KeyP"];

/** Si la tecla es de algún jugador (las demás no se tocan, así el navegador sigue andando). */
export function esTeclaDelJuego(codigo: string): boolean {
  return (
    codigo in TECLAS[0] ||
    codigo in TECLAS[1] ||
    codigo in TECLAS_SENAS[0] ||
    codigo in TECLAS_SENAS[1] ||
    TECLAS_PAUSA.includes(codigo)
  );
}

/** Con la tecla de gesto apretada, la dirección elige el gesto y el muñeco no camina. */
function aplicarGesto(entrada: EntradaJugador, conGesto: boolean): EntradaJugador {
  if (!conGesto) return entrada;
  entrada.gesto = gestoDeDireccion(entrada.avanzar, entrada.girar);
  entrada.avanzar = 0;
  entrada.girar = 0;
  return entrada;
}

/** Lo que piden las teclas apretadas para un jugador, cada eje entre -1 y 1. */
export function leerTeclasDe(jugador: Jugador, apretadas: Iterable<string>): EntradaJugador {
  const mapa = TECLAS[jugador];
  const senas = TECLAS_SENAS[jugador];
  const entrada = entradaQuieta();
  let conGesto = false;
  for (const codigo of apretadas) {
    if (TECLAS_PAUSA.includes(codigo)) entrada.pausa = true;
    if (senas[codigo] === "senalar") entrada.senalar = true;
    if (senas[codigo] === "gesto") conGesto = true;
    switch (mapa[codigo]) {
      case "adelante":
        entrada.avanzar += 1;
        break;
      case "atras":
        entrada.avanzar -= 1;
        break;
      case "izquierda":
        entrada.girar += 1;
        break;
      case "derecha":
        entrada.girar -= 1;
        break;
      case "saltar":
        entrada.saltar = true;
        break;
      case "brazoIzquierdo":
        entrada.brazoIzquierdo = true;
        break;
      case "brazoDerecho":
        entrada.brazoDerecho = true;
        break;
    }
  }
  return aplicarGesto(limitarEjes(entrada), conGesto);
}

// ── Mandos ─────────────────────────────────────────────────────────────────────────────────────────────────

/** Lo que se usa de un `Gamepad`: así las pruebas pasan uno de mentira. */
export interface MandoLeido {
  readonly index: number;
  readonly connected: boolean;
  readonly axes: readonly number[];
  readonly buttons: readonly { readonly pressed: boolean; readonly value: number }[];
}

/** Por debajo de esto la palanca cuenta como suelta (los mandos gastados nunca vuelven a 0 del todo). */
export const ZONA_MUERTA = 0.2;
/** Desde cuánto un gatillo analógico cuenta como apretado. */
const GATILLO = 0.3;

/** Botones del mapeo estándar (https://w3c.github.io/gamepad/#remapping). */
export const BOTON = {
  a: 0,
  x: 2,
  y: 3,
  lb: 4,
  rb: 5,
  lt: 6,
  rt: 7,
  back: 8,
  start: 9,
  arriba: 12,
  abajo: 13,
  izquierda: 14,
  derecha: 15,
} as const;

function apretado(mando: MandoLeido, boton: number): boolean {
  const b = mando.buttons[boton];
  return b !== undefined && (b.pressed || b.value > GATILLO);
}

/** Si el mando tiene algún botón apretado (para sumarse al juego). */
export function algunBoton(mando: MandoLeido): boolean {
  return mando.buttons.some((b) => b.pressed || b.value > GATILLO);
}

/** Palanca con zona muerta circular: dentro no cuenta, y fuera se reescala para que arranque en 0 sin saltos. */
export function aplicarZonaMuerta(x: number, y: number, zona = ZONA_MUERTA): [number, number] {
  const largo = Math.hypot(x, y);
  if (largo <= zona) return [0, 0];
  const escala = Math.min(1, (largo - zona) / (1 - zona)) / largo;
  return [x * escala, y * escala];
}

/** Lo que pide un mando de mapeo estándar. En la palanca, arriba es -y y derecha es +x. */
export function leerMando(mando: MandoLeido, zona = ZONA_MUERTA): EntradaJugador {
  const [x, y] = aplicarZonaMuerta(mando.axes[0] ?? 0, mando.axes[1] ?? 0, zona);
  const cruceta = (mas: number, menos: number) => (apretado(mando, mas) ? 1 : 0) - (apretado(mando, menos) ? 1 : 0);
  const entrada = limitarEjes({
    avanzar: -y + cruceta(BOTON.arriba, BOTON.abajo),
    girar: -x + cruceta(BOTON.izquierda, BOTON.derecha),
    saltar: apretado(mando, BOTON.a),
    brazoIzquierdo: apretado(mando, BOTON.lb) || apretado(mando, BOTON.lt),
    brazoDerecho: apretado(mando, BOTON.rb) || apretado(mando, BOTON.rt),
    pausa: apretado(mando, BOTON.start),
    senalar: apretado(mando, BOTON.y),
    gesto: null,
  });
  return aplicarGesto(entrada, apretado(mando, BOTON.x));
}

/** Junta dos entradas del mismo jugador (teclado y mando): los ejes se suman y los botones valen si alguno está. */
export function juntarEntradas(a: EntradaJugador, b: EntradaJugador): EntradaJugador {
  const junta = limitarEjes({
    avanzar: a.avanzar + b.avanzar,
    girar: 0,
    saltar: a.saltar || b.saltar,
    brazoIzquierdo: a.brazoIzquierdo || b.brazoIzquierdo,
    brazoDerecho: a.brazoDerecho || b.brazoDerecho,
    pausa: a.pausa || b.pausa,
    senalar: a.senalar || b.senalar,
    gesto: a.gesto ?? b.gesto,
  });
  // Teclado, mando y dedos juntos giran hasta 1; si uno ya trae el mouse (más de 1), hasta lo que trae
  junta.girar = limitarGiro(a.girar + b.girar, Math.max(1, Math.abs(a.girar), Math.abs(b.girar)));
  return junta;
}

/** El giro hasta `tope`, que nunca pasa del tope del muñeco. */
function limitarGiro(girar: number, tope: number = AJUSTES.andar.giroMaximo): number {
  const t = Math.min(tope, AJUSTES.andar.giroMaximo);
  return Math.max(-t, Math.min(t, girar));
}

// ── A quién va cada mando ──────────────────────────────────────────────────────────────────────────────────

/** Qué mando (por `Gamepad.index`) tiene cada jugador; `null` es que juega con el teclado. */
export type Asignacion = readonly [number | null, number | null];
export const SIN_MANDOS: Asignacion = [null, null];

export function jugadorDelMando(asignacion: Asignacion, mando: number): Jugador | undefined {
  return JUGADORES.find((j) => asignacion[j] === mando);
}

/** Suma un mando: va al jugador 2 si está libre (el 1 se queda con el teclado), si no al 1. Con los dos ocupados
 * no cambia nada. */
export function sumarMando(asignacion: Asignacion, mando: number): Asignacion {
  if (jugadorDelMando(asignacion, mando) !== undefined) return asignacion;
  if (asignacion[1] === null) return [asignacion[0], mando];
  if (asignacion[0] === null) return [mando, asignacion[1]];
  return asignacion;
}

/** Saca un mando (se desconectó): su jugador vuelve al teclado. */
export function quitarMando(asignacion: Asignacion, mando: number): Asignacion {
  return [asignacion[0] === mando ? null : asignacion[0], asignacion[1] === mando ? null : asignacion[1]];
}

/** Pasa el mando al otro jugador; si el otro tenía mando, se los cambian. */
export function cambiarDeJugador(asignacion: Asignacion, mando: number): Asignacion {
  if (jugadorDelMando(asignacion, mando) === undefined) return asignacion;
  return [asignacion[1], asignacion[0]];
}

// ── Entrada fija por la dirección ──────────────────────────────────────────────────────────────────────────

const CLAVES: Record<string, keyof EntradaJugador> = {
  andar: "avanzar",
  avanzar: "avanzar",
  girar: "girar",
  saltar: "saltar",
  izq: "brazoIzquierdo",
  brazoIzquierdo: "brazoIzquierdo",
  der: "brazoDerecho",
  brazoDerecho: "brazoDerecho",
  senalar: "senalar",
  pausa: "pausa",
  gesto: "gesto",
};

type Boton = "saltar" | "brazoIzquierdo" | "brazoDerecho" | "senalar";
const BOTONES_CON_INICIO: readonly string[] = ["saltar", "brazoIzquierdo", "brazoDerecho", "senalar"];

/** Desde qué paso se aprieta cada botón de una entrada fija (`saltar@30`); los que no tienen `@N`, desde el 0. */
export function pasosDeInicio(texto: string): Partial<Record<Boton, number>> {
  const desde: Partial<Record<Boton, number>> = {};
  for (const parte of texto.split(",")) {
    const [clave = "", paso = ""] = parte.trim().split("@");
    const campo = CLAVES[clave.split(":")[0] ?? ""];
    if (paso && campo && BOTONES_CON_INICIO.includes(campo)) desde[campo as Boton] = Number(paso) || 0;
  }
  return desde;
}

/** La entrada fija en el paso `paso`: los botones con `@N` recién se aprietan desde ese paso. */
export function entradaFijaEnPaso(fija: EntradaJugador, desde: Partial<Record<Boton, number>>, paso: number) {
  const entrada = { ...fija };
  for (const [boton, inicio] of Object.entries(desde) as [Boton, number][])
    entrada[boton] = fija[boton] && paso >= inicio;
  return entrada;
}

/** Lee `andar:1,girar:0.2,saltar` (una clave sola vale 1; `saltar@30` cuenta como apretado). Las claves que no
 * conoce no cuentan. */
export function leerEntradaFija(texto: string): EntradaJugador {
  const entrada = entradaQuieta();
  for (const parte of texto.split(",")) {
    const [clave = "", valor = "1"] = (parte.split("@")[0] ?? "").split(":").map((s) => s.trim());
    const campo = CLAVES[clave];
    const numero = Number(valor) || 0;
    if (campo === "avanzar" || campo === "girar") entrada[campo] = numero;
    else if (campo === "gesto") entrada.gesto = GESTOS.find((g) => g === valor) ?? null;
    else if (campo) entrada[campo] = numero !== 0;
  }
  return limitarEjes(entrada);
}

/** La entrada fija de los dos jugadores si la dirección la pide; si no, `undefined`. */
export function entradasFijas(parametros: URLSearchParams): [EntradaJugador, EntradaJugador] | undefined {
  const j1 = parametros.get("j1");
  const j2 = parametros.get("j2");
  const andar = parametros.get("andar");
  const girar = parametros.get("girar");
  if (j1 === null && j2 === null && andar === null && girar === null) return undefined;
  const viejo = [andar !== null && `andar:${andar}`, girar !== null && `girar:${girar}`].filter(Boolean).join(",");
  return [leerEntradaFija(j1 ?? viejo), leerEntradaFija(j2 ?? "")];
}

/** Desde qué paso aprieta sus botones cada jugador fijo (ver `pasosDeInicio`). */
function inicioDeBotones(parametros: URLSearchParams) {
  return [pasosDeInicio(parametros.get("j1") ?? ""), pasosDeInicio(parametros.get("j2") ?? "")] as const;
}

// ── Los controles vivos ────────────────────────────────────────────────────────────────────────────────────

export interface Controles {
  /** Lee teclado y mandos. Una vez por paso de físicas, antes de `muneco.pasar`. */
  leer(): readonly [EntradaJugador, EntradaJugador];
  /** Qué mando tiene cada jugador ahora. */
  readonly asignacion: Asignacion;
  /** Si la entrada viene fija de la dirección (capturas): teclado y mandos no cuentan. */
  readonly fija: boolean;
  /** Si se juega con los dedos (controles táctiles en pantalla). */
  readonly tactil: boolean;
  /** Avisa cuando un mando se suma, se va o cambia de jugador. */
  alCambiar(aviso: (asignacion: Asignacion) => void): void;
  /** Si alguno de los dos apretó pausa (Esc, P o Start de cualquier mando) desde la última vez que se preguntó.
   * Se pregunta en cada cuadro, aunque las físicas estén paradas (TU-15). */
  pedirPausa(): boolean;
  /** El mouse de la primera persona (lo maneja el jugador 1), si hay pantalla y la entrada no es fija. */
  readonly raton: Raton | null;
}

export interface OpcionesControles {
  parametros?: URLSearchParams;
  /** De dónde salen los mandos; por defecto `navigator.getGamepads()`. */
  mandos?: () => readonly (MandoLeido | null)[];
  /** Dónde se escucha el teclado; por defecto `window` (no hay en Node). */
  teclado?: Pick<Window, "addEventListener">;
  /** Los controles táctiles; por defecto se ponen solos en pantallas táctiles (ver tactil.ts). */
  tactil?: Tactil | null;
  /** El mouse; por defecto se pone solo en el navegador con la entrada libre (ver raton.ts). */
  raton?: Raton | null;
}

function mandosDelNavegador(): readonly (MandoLeido | null)[] {
  if (typeof navigator === "undefined" || typeof navigator.getGamepads !== "function") return [];
  return navigator.getGamepads();
}

export function crearControles(opciones: OpcionesControles = {}): Controles {
  const parametrosFijos = opciones.parametros ?? parametrosDeLaDireccion();
  const fijas = entradasFijas(parametrosFijos);
  const desde = inicioDeBotones(parametrosFijos);
  let pasoFijo = 0;
  const obtenerMandos = opciones.mandos ?? mandosDelNavegador;
  const avisos: ((a: Asignacion) => void)[] = [];
  let asignacion: Asignacion = SIN_MANDOS;
  /** Si Back estaba apretado en el paso anterior, por mando: cambia de jugador al apretarlo, no mientras se tiene. */
  const backAntes = new Map<number, boolean>();
  /** Lo mismo con Start, para la pausa; y las veces que se apretó una tecla de pausa sin preguntar todavía. */
  const startAntes = new Map<number, boolean>();
  let pausasPedidas = 0;

  const tactil =
    opciones.tactil !== undefined
      ? opciones.tactil
      : // Con entrada fija no hay dedos, salvo `&tactil` (para las capturas de los controles)
        (!fijas || parametrosFijos.has("tactil")) &&
          typeof document !== "undefined" &&
          hayPantallaTactil(parametrosFijos)
        ? crearTactil()
        : null;

  const raton =
    opciones.raton !== undefined
      ? opciones.raton
      : !fijas && typeof document !== "undefined" && !tactil
        ? crearRaton()
        : null;

  const apretadas = new Set<string>();
  const teclado = opciones.teclado ?? (typeof window === "undefined" ? undefined : window);
  if (!fijas && teclado) {
    teclado.addEventListener("keydown", (e) => {
      if (!esTeclaDelJuego(e.code)) return;
      e.preventDefault();
      if (TECLAS_PAUSA.includes(e.code) && !e.repeat) pausasPedidas++;
      apretadas.add(e.code);
    });
    teclado.addEventListener("keyup", (e) => {
      apretadas.delete(e.code);
    });
    teclado.addEventListener("blur", () => apretadas.clear());
  }

  const cambiar = (nueva: Asignacion) => {
    if (nueva[0] === asignacion[0] && nueva[1] === asignacion[1]) return;
    asignacion = nueva;
    for (const aviso of avisos) aviso(asignacion);
  };

  return {
    get asignacion() {
      return asignacion;
    },
    fija: fijas !== undefined,
    tactil: tactil !== null,
    raton,
    alCambiar(aviso) {
      avisos.push(aviso);
    },
    pedirPausa() {
      // Cada aviso se consume aunque otro ya haya pedido la pausa: si no, quedaría para el cuadro siguiente
      const conDedos = tactil?.pedirPausa() ?? false;
      const conRaton = raton?.pedirPausa() ?? false;
      let pedida = pausasPedidas > 0 || conDedos || conRaton;
      pausasPedidas = 0;
      if (fijas) return pedida;
      for (const m of obtenerMandos()) {
        if (!m?.connected) continue;
        const start = apretado(m, BOTON.start);
        if (start && !startAntes.get(m.index)) pedida = true;
        startAntes.set(m.index, start);
      }
      return pedida;
    },
    leer() {
      if (fijas) {
        const paso = pasoFijo++;
        return [entradaFijaEnPaso(fijas[0], desde[0], paso), entradaFijaEnPaso(fijas[1], desde[1], paso)] as const;
      }
      const conectados = new Map<number, MandoLeido>();
      for (const m of obtenerMandos()) if (m?.connected) conectados.set(m.index, m);

      // Los que se fueron sueltan a su jugador
      let nueva = asignacion;
      for (const j of JUGADORES) {
        const indice = nueva[j];
        if (indice !== null && !conectados.has(indice)) {
          nueva = quitarMando(nueva, indice);
          backAntes.delete(indice);
        }
      }
      // Los nuevos se suman al apretar cualquier botón; los de siempre cambian de jugador con Back
      for (const [indice, mando] of conectados) {
        const back = apretado(mando, BOTON.back);
        if (jugadorDelMando(nueva, indice) === undefined) {
          if (algunBoton(mando)) nueva = sumarMando(nueva, indice);
        } else if (back && !backAntes.get(indice)) {
          nueva = cambiarDeJugador(nueva, indice);
        }
        backAntes.set(indice, back);
      }
      cambiar(nueva);

      const salida = JUGADORES.map((j) => {
        const deTeclado = leerTeclasDe(j, apretadas);
        const indice = asignacion[j];
        const mando = indice === null ? undefined : conectados.get(indice);
        const conMando = mando ? juntarEntradas(deTeclado, leerMando(mando)) : deTeclado;
        const conDedos = tactil ? juntarEntradas(conMando, tactil.leer(j)) : conMando;
        if (j !== 0 || !raton) return conDedos;
        const delRaton = raton.leer();
        conDedos.girar = limitarGiro(conDedos.girar + delRaton.girar);
        conDedos.brazoIzquierdo ||= delRaton.brazoIzquierdo;
        conDedos.brazoDerecho ||= delRaton.brazoDerecho;
        return conDedos;
      });
      return [salida[0] ?? entradaQuieta(), salida[1] ?? entradaQuieta()];
    },
  };
}

function limitarEjes(e: EntradaJugador): EntradaJugador {
  e.avanzar = Math.max(-1, Math.min(1, e.avanzar));
  e.girar = Math.max(-1, Math.min(1, e.girar));
  return e;
}
