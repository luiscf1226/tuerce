// Un nivel con el formato nuevo (TU-11), para dos jugadores en el mismo lugar como la escena `dos`: la escena sale
// de un .glb de niveles/ y su guion, con puntos de control y reaparición junto al compañero. Están los 17 de la
// historia (niveles/00-patio a 16-medianoche, en orden en src/niveles/orden.ts) y dos de prueba (98-piezas, 99-prueba).
//
// Parámetros (además de los de `dos`: `&j1=`, `&j2=`, `&ayuda`, `&menu`):
//   &nivel=patio     qué nivel abrir (ver src/niveles/lista.ts); sin él, El patio
//   &punto=N         empieza en ese punto de control, como al retomar un avance guardado
//   &vista=todo      la cámara quieta, lejos, mirando el nivel entero (para las capturas)
//   &vista=x,y,z     la cámara quieta mirando ese punto desde la dirección de siempre (el nido del secreto)
//   &contrarreloj    una carrera (TU-32): desde la salida y con el reloj arriba, que arranca cuando alguno se mueve
//                    y se para en la meta. Sin red, el tiempo queda en este navegador (en línea lo guarda Convex,
//                    ver en-linea.ts). `&punto` solo vale en el mismo lugar, para probar.
//   &noche[=semilla] Noche de tuerce (TU-33): de noche y con una trampa sorpresa; `&trampa=<nombre>` la fuerza
//                    (ver src/niveles/noche.ts). En línea la elige el anfitrión y el invitado la recibe en las fotos.
//   &ganar=N         para probar (en desarrollo, o con `?congelar=` para las capturas): en el paso N la pareja
//                    alcanza la meta sin caminar hasta ahí, como si llegara (en La medianoche se encienden los fuegos);
//                    con `&punto=` la meta, cuenta como llegar ahí mismo
//   &pista           la luciérnaga que señala hacia dónde seguir, sin esperar los 2 minutos (TU-62)
//   &jugar           empieza jugando, sin el menú del nivel (los enlaces del menú, del tutorial y de la llegada)
//   &ayuda-mision    la hoja de la misión con la ayuda abierta (todos los pasos y los controles), como con la H
//   &pausa           empieza en pausa, con lo que va de la misión y las acciones de la pausa (para las capturas)
//
// La pausa (TU-60): «Volver al punto de control» pone a los dos juntos en el último de la pareja y «Empezar el nivel
// de nuevo» lo vuelve a abrir desde la salida, por la niebla. Retomar aquí: cada punto de control que la pareja
// alcanza jugando en este navegador (no en el contrarreloj ni de noche) queda guardado para «Seguir la historia», y
// al ganar el nivel se borra (ui/historia.ts). En línea, en-linea.ts decide qué ofrece la pausa.
//
// Al entrar (TU-62): el cartel con el número, el nombre y el lugar del nivel, el fundido en niebla al abrirlo y al
// reaparecer, y la luciérnaga si pasan 2 minutos sin llegar al próximo punto de control (escenas/orientacion.ts).
//
// La meta (TU-57): fuera del contrarreloj, un rato después de llegar aparece «Nivel ganado» con «Siguiente nivel» y
// «Menú» (src/ui/llegada.ts) y los muñecos dejan de recibir entrada; después de La medianoche, el final. En línea
// lo muestra en-linea.ts.
//
// El secreto y el logro del nivel (TU-29) se avisan arriba al centro (src/ropero/aviso.ts); en línea, además, se
// guardan en Convex. La hoja de la misión (src/ui/mision.ts), arriba a la izquierda, los lista con la meta.
//
// En línea (`?escena=en-linea`) se juega esta misma escena: `enRed` decide las entradas de cada paso, como en `dos`.
// El invitado no simula: no corre el guion, ni los puntos de control, ni las caídas; los cuerpos (también la
// compuerta) llegan en la foto del anfitrión.
import type RAPIER from "@dimforge/rapier3d-compat";
import * as THREE from "three";
import { type CamaraDeDos, crearCamaraDeDos, despejadoEnElMundo, ENCUADRE, espacioDeLosOjos } from "../camara";
import { elegirCamara, mirarConElRaton } from "../camara/elegir";
import type { PrimeraPersona } from "../camara/primera-persona";
import { crearAyuda } from "../entrada/ayuda";
import { crearControles, entradaQuieta } from "../entrada/mandos";
import { parametrosDeLaDireccion } from "../entrada/teclado";
import { materialOjo, materialPanuelo, materialTela, type Panuelo } from "../imagen";
import { GUIAS } from "../misiones/guias";
import { objetivosDelNivel } from "../misiones/nivel";
import { crearTablero, type Tablero } from "../misiones/tablero";
import { PASO } from "../motor/bucle";
import type { Rapier } from "../motor/fisica";
import { crearMallaMuneco, crearMuneco, type Muneco } from "../muneco";
import { armarNivel, cargarNivel, crearNivel, type GuionDeNivel, type Nivel, type PlanoDeNivel } from "../niveles";
import { anotarTiempoAqui, crearReloj, formatearTiempo, marcarGanadoAqui, seMueve } from "../niveles/contrarreloj";
import { NIVEL_INICIAL, NIVELES } from "../niveles/lista";
import { crearNoche, leerNoche, type Noche } from "../niveles/noche";
// La medianoche (TU-49)
import type { Fuegos } from "../niveles/piezas-medianoche";
import { avisarPremios } from "../ropero/aviso";
import { vestuarioDe } from "../ropero/vestuario";
import { crearOido, cuerposQueSuenan, type Oido, sueloDelMaterial } from "../sonido";
import { crearJuego, crearSenas } from "../ui";
import { crearMarcador, mostrarLlegada } from "../ui/contrarreloj";
import { irConFundido } from "../ui/fundido";
import { borrarPuntoAqui, direccionDesdeLaSalida, guardarPuntoAqui, puntosGuardadosAqui } from "../ui/historia";
import {
  accionesDeLaMeta,
  direccionDelNivel,
  esperaDelPanel,
  finDeNivel,
  loQueSigue,
  mostrarFinal,
  mostrarNivelGanado,
} from "../ui/llegada";
import { type AccionesDelNivel, crearInterfaz } from "../ui/menu";
import { crearHojaDeMision, type HojaDeMision } from "../ui/mision";
import { mostrarCartel } from "../ui/noche";
import { COLORES } from "./colores";
import type { PasoEnRed } from "./dos";
import type { EscenaDeJuego } from "./index";
import { crearOrientacion, type Orientacion } from "./orientacion";
import type { AvanceDeNivel, Vestir } from "./tipos";

/** La cámara: hacia dónde queda de lo que mira, un poco más alta que en `dos` para ver los huecos. */
const DIRECCION_CAMARA = new THREE.Vector3(0.35, 0.42, 1);
/** Con `&vista=todo`: desde dónde y hacia dónde mira la cámara quieta, para un nivel de hasta `largo` metros (los
 * más largos, como El pinar, la alejan en proporción y la centran). */
const VISTA_TODO = { desde: new THREE.Vector3(9, 10, 24), hacia: new THREE.Vector3(9, -0.5, 0), largo: 32 };
/** Con `&vista=x,y,z`: a cuánto del punto queda la cámara. */
const VISTA_PUNTO = 7;
/** La medianoche (TU-49): con fuegos artificiales en el cielo, la cámara se aleja (m) y mira hacia arriba (radianes),
 * con la pareja abajo, mirándolos desde la playa. */
const MIRAR_AL_CIELO = { atras: 3, angulo: 0.3 };

export type EscenaNivel = EscenaDeJuego & {
  readonly munecos: readonly [Muneco, Muneco];
  readonly tablero: Tablero;
  readonly nivel: Nivel;
  readonly camaraDeDos: CamaraDeDos;
  /** La primera persona, salvo con `&camara=clasica`. */
  readonly primera: PrimeraPersona | undefined;
  readonly vestir: Vestir;
  /** La Noche de tuerce (TU-33): de día mientras no tenga trampa. */
  readonly noche: Noche;
  /** El cartel, el fundido y la luciérnaga (TU-62). */
  readonly orientacion: Orientacion;
  /** El sonido (TU-59). */
  readonly oido: Oido;
  /** Lo que ofrece la pausa sobre el nivel (TU-60); en línea lo ajusta en-linea.ts. */
  readonly pausa: AccionesDelNivel;
};

/** Baja el .glb del nivel que pide la dirección (`&nivel=`) y devuelve cómo armar su escena. */
export async function bajarNivel(
  parametros: URLSearchParams,
): Promise<(rapier: Rapier, mundo: RAPIER.World, parametros: URLSearchParams, enRed?: PasoEnRed) => EscenaNivel> {
  const cual = parametros.get("nivel") ?? NIVEL_INICIAL;
  const datos = NIVELES[cual];
  if (!datos) throw new Error(`No existe el nivel «${cual}». Hay: ${Object.keys(NIVELES).join(", ")}`);
  const plano = await cargarNivel(datos.escena);
  return (rapier, mundo, parametros, enRed) =>
    armarEscenaNivel(rapier, mundo, plano, datos.crearGuion(), parametros, enRed);
}

/** Baja el .glb del nivel que pide la dirección y arma la escena. */
export async function crearEscenaNivel(
  rapier: Rapier,
  mundo: RAPIER.World,
  parametros: URLSearchParams = parametrosDeLaDireccion(),
): Promise<EscenaNivel> {
  return (await bajarNivel(parametros))(rapier, mundo, parametros);
}

/** Arma la escena con un plano ya leído (las pruebas lo leen del disco). */
export function armarEscenaNivel(
  rapier: Rapier,
  mundo: RAPIER.World,
  plano: PlanoDeNivel,
  guion: GuionDeNivel,
  parametros: URLSearchParams,
  enRed?: PasoEnRed,
): EscenaNivel {
  const armado = armarNivel(rapier, mundo, plano);
  const { escena } = armado;
  const salida = plano.puntos[0];
  if (!salida) throw new Error("el nivel no tiene salida");

  // Los dos muñecos de verdad, en la salida, con la tela y los pañuelos de la imagen
  const vestir = (indice: 0 | 1, panuelo: Panuelo) => {
    const { posicion, rumbo } = salida.lugares[indice];
    const muneco = crearMuneco(rapier, mundo, { posicion, rumbo, indice });
    const malla = crearMallaMuneco(
      muneco,
      {
        cuerpo: materialTela(COLORES.silueta, { repetir: 1, relieve: 2.5 }),
        panuelo: materialPanuelo(panuelo, { repetir: 2 }),
        ojos: materialOjo(),
      },
      vestuarioDe(parametros, indice),
    );
    escena.add(malla.grupo);
    return { muneco, malla };
  };
  const jugadores = [vestir(0, "rojo"), vestir(1, "turquesa")] as const;
  const munecos = [jugadores[0].muneco, jugadores[1].muneco] as const;
  armado.sombrear(munecos); // la sombra de contacto (TU-61)
  const nivel = crearNivel({ rapier, mundo, plano, armado, munecos, guion });

  const controles = crearControles({ parametros });
  const conPantalla = typeof document !== "undefined";
  if (conPantalla && (!controles.fija || parametros.has("ayuda"))) {
    crearAyuda(controles, { siempre: parametros.has("ayuda") });
  }
  // Con `&jugar` (venir del menú, del tutorial o del nivel anterior) empieza jugando: el menú ya se vio
  const conMenu = conPantalla && !parametros.has("jugar") && (!controles.fija || parametros.has("menu"));
  const juego = crearJuego(conMenu ? "menu" : "jugando");
  // La pausa sobre el nivel (TU-60). En línea no ofrece nada hasta que en-linea.ts sepa quién es el anfitrión
  const pausa: AccionesDelNivel = { puntoDeControl: () => nivel.avance.puntoDeControl() };
  // En el contrarreloj no: volver al punto en plena carrera es un atajo
  if (!enRed && !parametros.has("contrarreloj")) {
    pausa.volverAlPunto = () => avance.irA(nivel.avance.puntoDeControl());
  }
  if (!enRed && conPantalla) {
    // Empezar de nuevo también olvida el punto guardado: si se van antes del primero, «Seguir la historia» no los
    // devuelve al punto viejo
    pausa.empezarDeNuevo = () => {
      borrarPuntoAqui(clave);
      irConFundido(direccionDesdeLaSalida(location.search));
    };
  }
  // La hoja de la misión se arma más abajo; la pausa le pide lo que va cada vez que se abre
  let hoja: HojaDeMision | undefined;
  const interfaz = conPantalla
    ? crearInterfaz(juego, controles, { mision: () => hoja?.resumen() ?? null, nivel: pausa })
    : undefined;
  if (conPantalla) avisarPremios(nivel.premios);
  const quietas = [entradaQuieta(), entradaQuieta()] as const;
  const senas = crearSenas(rapier, mundo, escena, munecos);
  const noche = crearNoche(
    { rapier, mundo, escena, munecos, jirones: armado.niebla.grupo, ...(conPantalla ? { cartel: mostrarCartel } : {}) },
    // De noche no hay contrarreloj: la luna o el viento cambiarían los tiempos de la tabla, que es de día
    parametros.has("contrarreloj")
      ? undefined
      : leerNoche(parametros, undefined, NIVELES[parametros.get("nivel") ?? NIVEL_INICIAL]?.sinTrampas),
  );

  const clasica = () => crearCamaraDeDos({ direccion: DIRECCION_CAMARA, despejado: despejadoEnElMundo(rapier, mundo) });
  // Con `&vista=` la cámara queda quieta (capturas): la de los dos, sin la mira de la primera persona
  const { camaraDeDos, primera } = parametros.has("vista")
    ? { camaraDeDos: clasica(), primera: undefined }
    : elegirCamara(parametros, jugadores, clasica, espacioDeLosOjos(rapier, mundo));
  // Las plantas del primer plano van pegadas al borde de la cámara de los dos: desde los ojos de un muñeco sobran
  if (primera) armado.primerPlano.visible = false;
  const vista = parametros.get("vista");
  const punto3 = vista?.split(",").map(Number);
  const vistaPunto =
    punto3?.length === 3 && punto3.every(Number.isFinite) ? new THREE.Vector3().fromArray(punto3) : null;
  const vistaTodo = vista === "todo" || vistaPunto !== null;
  const camara = vistaTodo ? new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 200) : camaraDeDos.camara;
  if (vistaPunto) {
    camara.position.copy(DIRECCION_CAMARA).setLength(VISTA_PUNTO).add(vistaPunto);
    camara.lookAt(vistaPunto);
  }
  /** Con `&vista=todo`, cuánto más lejos que lo de siempre queda la cámara (1 para los niveles cortos). */
  let lejos = 1;
  if (vistaTodo && !vistaPunto) {
    const limites = new THREE.Box3();
    for (const s of plano.solidos) limites.union(new THREE.Box3().setFromObject(s.objeto));
    const largo = limites.max.x - limites.min.x;
    if (largo <= VISTA_TODO.largo) {
      camara.position.copy(VISTA_TODO.desde);
      camara.lookAt(VISTA_TODO.hacia);
    } else {
      lejos = largo / VISTA_TODO.largo;
      const x = (limites.min.x + limites.max.x) / 2;
      const y = Math.max(0, (limites.min.y + limites.max.y) / 2);
      camara.position.set(x, VISTA_TODO.desde.y * lejos + y, VISTA_TODO.desde.z * lejos);
      camara.lookAt(x, VISTA_TODO.hacia.y + y, 0);
    }
  }
  if (vistaTodo) {
    armado.primerPlano.visible = vistaPunto !== null; // el nivel entero se ve sin plantas delante (TU-61)
    // Desde lejos, la niebla se corre para que el nivel entero se lea
    if (escena.fog instanceof THREE.Fog) {
      const atras = VISTA_TODO.desde.z * (lejos - 1);
      escena.fog.near = plano.niebla.cerca + 12 + atras;
      escena.fog.far = plano.niebla.lejos + 22 + atras;
    }
  }
  // La medianoche (TU-49): los fuegos artificiales del nivel, que piden mirar al cielo
  const fuegos = armado.piezasDeJuego.lista.filter((p): p is Fuegos => p.cual === "fuegos");
  // Entrar a un nivel y no perderse (TU-62)
  const orientacion = crearOrientacion({
    escena,
    plano,
    clave: parametros.get("nivel") ?? NIVEL_INICIAL,
    avance: nivel.avance,
    munecos,
    ...(vistaTodo ? {} : { camaraDeDos }),
    parametros,
    conPantalla,
    enRed: enRed !== undefined,
  });
  const seguirConLaCamara = () =>
    camaraDeDos.seguir(munecos[0].partes.pelvis.translation(), munecos[1].partes.pelvis.translation());

  /** Al reaparecer, la malla salta al lugar nuevo sin dibujarse a mitad de camino. */
  const saltarMalla = (jugador: 0 | 1) => {
    jugadores[jugador].malla.guardar();
    jugadores[jugador].malla.guardar();
  };
  // El avance de la escena: el del nivel, pero las mallas saltan al lugar nuevo (al retomar un avance guardado o el
  // mundo que devolvió el invitado) en vez de dibujarse un cuadro a mitad de camino
  const saltarMallas = () => {
    saltarMalla(0);
    saltarMalla(1);
  };
  const avance: AvanceDeNivel = {
    ...nivel.avance,
    irA(n) {
      nivel.avance.irA(n);
      saltarMallas();
    },
    retomar(n) {
      nivel.avance.retomar(n);
      saltarMallas();
    },
  };
  // Contrarreloj (TU-32): desde la salida. Llegar a la meta gana el nivel (y abre su contrarreloj) y para el reloj
  const clave = parametros.get("nivel") ?? NIVEL_INICIAL;
  const reloj = parametros.has("contrarreloj") ? crearReloj() : undefined;
  // La meta (TU-57): en el mismo lugar y fuera del contrarreloj, el panel «Nivel ganado» (o el final) un rato después
  const fin = finDeNivel(clave);
  const conPanel = !enRed && conPantalla && !reloj;
  /** El paso en que llegaron a la meta, y si ya se mostró el panel (desde ahí los muñecos no reciben entrada). */
  let llegaronEn: number | undefined;
  let conElPanel = false;
  // Retomar aquí (TU-60): jugando de día y sin reloj en este navegador (las capturas, con `?congelar`, no dejan rastro)
  const guardaElPunto =
    !enRed &&
    conPantalla &&
    !reloj &&
    !parametros.has("noche") &&
    !parametros.has("trampa") &&
    !parametros.has("congelar");
  nivel.avance.alCambiar((alcanzado) => {
    if (guardaElPunto) {
      if (alcanzado >= nivel.avance.meta) borrarPuntoAqui(clave);
      else guardarPuntoAqui(clave, alcanzado);
    }
    if (alcanzado < nivel.avance.meta) return;
    reloj?.llegar();
    if (!enRed && conPantalla) marcarGanadoAqui(clave);
    llegaronEn ??= pasos;
  });
  const siguienteConFundido =
    fin.cual === "siguiente" ? () => irConFundido(direccionDelNivel(fin.siguiente.clave, false)) : undefined;
  const mostrarLaMeta = () => {
    conElPanel = true;
    if (fin.cual === "final") mostrarFinal();
    else
      mostrarNivelGanado({
        nombre: plano.nombre,
        nota: fin.cual === "siguiente" ? loQueSigue(fin.siguiente) : "",
        // Al siguiente, por la niebla (TU-62)
        acciones: accionesDeLaMeta(fin, siguienteConFundido),
      });
  };
  const ganar = Number(parametros.get("ganar"));
  const ganarEn =
    !enRed && parametros.has("ganar") && Number.isFinite(ganar) && (import.meta.env.DEV || parametros.has("congelar"))
      ? ganar
      : undefined;
  const marcador = reloj && conPantalla ? crearMarcador(`Contrarreloj · ${plano.nombre}`) : undefined;
  if (reloj && conPantalla && !enRed) {
    reloj.alLlegar((pasos) => {
      const mejor = anotarTiempoAqui(clave, pasos);
      mostrarLlegada({
        titulo: `Llegaron a la meta · ${plano.nombre}`,
        pasos,
        nota: mejor < pasos ? `Su mejor aquí: ${formatearTiempo(mejor)}` : "¡Su mejor tiempo aquí!",
        acciones: [
          { texto: "Otra carrera", fuerte: true, alApretar: () => location.reload() },
          { texto: "Tablas en línea", href: "?escena=tabla" },
        ],
      });
    });
  }

  // El sonido (TU-59): lo que pisa cada uno según el material de cada sólido, las piezas y el ambiente del nivel
  const oido = crearOido({
    munecos,
    cuerpos: cuerposQueSuenan(armado),
    aguas: armado.aguas,
    pisables: [
      ...plano.solidos.map((s) => ({ objeto: s.objeto, suelo: sueloDelMaterial(s.material, clave) })),
      ...armado.piezasDeJuego.solidas.map((p) => ({ objeto: p.objeto, suelo: "madera" as const })),
    ],
    suelo: sueloDelMaterial("suelo", clave),
    ambiente: clave,
    deNoche: () => noche.trampa !== undefined,
    juego,
  });

  // La misión del nivel: llegar a la meta y, si quieren, el secreto y el logro. La hoja va arriba a la izquierda,
  // salvo en el contrarreloj (que tiene su reloj) y con la cámara quieta de las capturas del nivel entero
  // Con la guía del nivel (src/misiones/guias.ts): de qué se trata, el tramo que toca y por dónde buscar el secreto
  const tablero = crearTablero(objetivosDelNivel(nivel.avance, nivel.premios, GUIAS[clave]));
  if (conPantalla && !reloj && !vistaTodo)
    hoja = crearHojaDeMision(tablero, {
      titulo: `Misión · ${plano.nombre}`,
      modo: "lista",
      enLinea: enRed !== undefined,
      tactil: controles.tactil,
    });
  if (hoja && parametros.has("ayuda-mision")) hoja.alternarAyuda(true);

  let pasos = 0;
  let punto = Number(parametros.get("punto"));
  // Un punto guardado aquí que ya es la meta o no existe (de una versión vieja del nivel, con más puntos) dejaría a
  // la pareja en la meta sin «Nivel ganado» y sin borrarlo: se olvida y se empieza en la salida. Un `&punto=` que
  // no viene de lo guardado (las capturas, `&ganar=`) se respeta
  if (punto >= nivel.avance.meta && puntosGuardadosAqui()[clave] === punto) {
    borrarPuntoAqui(clave);
    punto = 0;
  }
  if (parametros.has("punto") && Number.isFinite(punto) && !(reloj && enRed)) avance.irA(punto);
  tablero.pasar();
  // Ya en el punto de partida, para que la pausa muestre el tramo que va y en qué punto de control están
  if (conPantalla && parametros.has("pausa")) {
    juego.jugar();
    juego.pausar();
  }
  seguirConLaCamara();

  return {
    nombre: "nivel",
    escena,
    camara,
    ...(vistaTodo ? {} : { vistas: camaraDeDos.vistas }),
    camaraDeDos,
    primera,
    raton: controles.raton,
    juego,
    ...(interfaz ? { interfaz } : {}),
    munecos,
    tablero,
    nivel,
    avance,
    ...(reloj ? { reloj } : {}),
    premios: nivel.premios,
    vestir: (jugador, vestuario) => jugadores[jugador].malla.vestir(vestuario),
    noche,
    orientacion,
    oido,
    pausa,
    pasar() {
      if (pasos === ganarEn) {
        nivel.avance.retomar(nivel.avance.meta);
        llegaronEn ??= pasos; // también si ya estaban en la meta (`&punto=` la meta)
      }
      if (conPanel && !conElPanel && llegaronEn !== undefined && pasos - llegaronEn >= esperaDelPanel(fin))
        mostrarLaMeta();
      const leidas = noche.entradas(juego.atienden && !conElPanel ? controles.leer() : quietas);
      const entradas = enRed ? enRed(leidas) : leidas;
      if (entradas) {
        const rojo = senas.entrada(0, entradas[0]);
        const turquesa = senas.entrada(1, entradas[1]);
        nivel.antes([rojo, turquesa]);
        munecos[0].pasar(rojo);
        munecos[1].pasar(turquesa);
        noche.antes();
        if (juego.atienden) noche.anunciar();
        mundo.step();
        // El reloj cuenta este paso antes de los puntos de control: el paso que llega a la meta también vale
        if (reloj && (reloj.pasos > 0 || seMueve(entradas[0]) || seMueve(entradas[1]))) reloj.pasar();
        for (const { jugador } of nivel.despues()) saltarMalla(jugador);
      }
      senas.apuntar();
      jugadores[0].malla.guardar();
      jugadores[1].malla.guardar();
      armado.guardar();
      tablero.pasar();
      seguirConLaCamara();
      orientacion.pasar(juego.atienden && !conElPanel);
      oido.pasar();
      pasos++;
    },
    dibujar(alfa) {
      jugadores[0].malla.dibujar(alfa);
      jugadores[1].malla.dibujar(alfa);
      noche.dibujar(alfa);
      const segundos = (pasos - 1 + alfa) * PASO;
      armado.dibujar(alfa, segundos);
      senas.dibujar(segundos);
      if (reloj) marcador?.poner(reloj.pasos, reloj.llego);
      if (vistaTodo) return;
      mirarConElRaton(primera, controles, juego.atienden && !conElPanel);
      camaraDeDos.dibujar(alfa);
      // La medianoche (TU-49): con fuegos en el cielo (y la pantalla sin partir), la cámara se aleja y mira arriba
      const cielo = camaraDeDos.partida ? 0 : Math.max(0, ...fuegos.map((f) => f.cielo));
      if (cielo > 0.001) {
        camara.translateZ(cielo * MIRAR_AL_CIELO.atras);
        camara.rotateX(cielo * MIRAR_AL_CIELO.angulo);
      }
      if (escena.fog instanceof THREE.Fog) {
        // La niebla espesa (TU-33) acorta la del nivel, pero no la de la cámara: los dos se siguen viendo
        const atras = cielo * MIRAR_AL_CIELO.atras;
        escena.fog.near = plano.niebla.cerca * noche.niebla + camaraDeDos.distancia - ENCUADRE.cerca + atras;
        escena.fog.far = plano.niebla.lejos * noche.niebla + camaraDeDos.distancia - ENCUADRE.cerca + atras;
      }
      // Con la cámara ya puesta: el cartel, la niebla del fundido y la luciérnaga en el cuadro (TU-62)
      orientacion.dibujar(alfa);
    },
  };
}
