// Todos los números del muñeco en un solo lugar: medidas del cuerpo, masas y la afinación del equilibrio.
// Unidades: metros, kilos, segundos y radianes. El muñeco mira hacia +z en su marco local; arriba es +y.

/** Medidas del cuerpo, de pie, con las suelas en y = 0. Proporciones de docs/arte/14-personajes: cabeza grande y
 * redonda, panza de trapo, piernas cortas y brazos largos que cuelgan hasta media pierna. */
export const MEDIDAS = {
  pelvis: { radio: 0.15, y: 0.5 },
  torso: { radio: 0.17, medioAlto: 0.1, y: 0.76 },
  cabeza: { radio: 0.23, y: 1.21 },
  /** Altura del cuello: donde se une la cabeza al torso. */
  cuello: 1.0,
  brazo: { radio: 0.055, largo: 0.36, mano: 0.075, hombroX: 0.21, hombroY: 0.95 },
  /** Cadera: donde se une el muslo a la pelvis. El muslo y la canilla miden lo mismo. */
  cadera: { x: 0.085, y: 0.46 },
  muslo: { radio: 0.07, largo: 0.19 },
  canilla: { radio: 0.062, largo: 0.19 },
  /** El pie es una caja pegada a la canilla, un poco adelantada. */
  pie: { medioAncho: 0.065, medioAlto: 0.04, medioLargo: 0.1, adelante: 0.035 },
} as const;

/** Masas de cada parte, en kilos (unos 19 en total). */
export const MASAS = {
  pelvis: 4,
  torso: 6,
  cabeza: 3,
  brazo: 0.9,
  muslo: 1.2,
  canilla: 1,
} as const;

/** Inercia extra (kg·m²) que se suma a la de las formas. Un tronco con más inercia de la real gira más pesado, así
 * que el empuje de las piernas al dar el paso y el peso de la cabeza no lo voltean: es el truco de siempre para que
 * un ragdoll activo se vea firme sin ganancias enormes. */
export const INERCIA_EXTRA = {
  pelvis: 0.35,
  torso: 0.45,
  cabeza: 0.05,
} as const;

export const AJUSTES = {
  /** Suspensión: un rayo desde la pelvis al suelo y un resorte que la sostiene a la altura de estar de pie.
   * `frecuencia` (rad/s) y `amortiguacion` (1 = crítica) definen el resorte; la fuerza se escala con la masa total,
   * así que no cambia si cambian las masas. */
  suspension: {
    frecuencia: 9,
    amortiguacion: 0.8,
    /** Cuánto más allá de la altura de pie todavía cuenta como «en el suelo». */
    alcanceExtra: 0.25,
    /** Tope de la fuerza, en veces el peso del muñeco, para que un golpe contra el suelo no lo catapulte. */
    fuerzaMaxima: 3,
    /** Al caminar sube un poco la pelvis: así los pies no se arrastran contra el suelo y no lo frenan. */
    subirAlCaminar: 0.015,
  },

  /** Erguirse: cada parte del tronco recibe un torque PD que la lleva a estar derecha y mirando al rumbo.
   * Las ganancias son de aceleración (se multiplican por la inercia de cada cuerpo), con `frecuencia` en rad/s. */
  erguir: {
    pelvis: { frecuencia: 16, amortiguacion: 1 },
    torso: { frecuencia: 14, amortiguacion: 1 },
    cabeza: { frecuencia: 10, amortiguacion: 1 },
    /** Al caminar el torso se inclina hacia adelante, como quien va apurado. */
    inclinacionAlCaminar: 0.12,
  },

  /** Brazos: cuelgan con un torque PD suave respecto al torso y se balancean al revés que las piernas. */
  brazos: {
    frecuencia: 6,
    amortiguacion: 0.7,
    /** Separación de los brazos hacia afuera, para que no rocen la panza. */
    abrir: 0.12,
    balanceo: 0.5,
    /** Con su botón apretado, el brazo sube hacia adelante, hacia donde mira el muñeco (TU-05). Un PD más fuerte,
     * porque tiene que sostener el brazo (y lo que agarre) contra la gravedad. */
    alzar: { frecuencia: 20, amortiguacion: 0.9, elevacion: 1 },
  },

  /** Agarrar (TU-05): la mano alzada que toca algo se une a eso con una rótula hasta que se suelta el botón. */
  agarre: {
    /** Cuánto más allá de la mano todavía cuenta como tocar (m). */
    margen: 0.03,
    /** La mano agarra recién cuando llega a esta distancia por debajo del hombro: mientras sube, no (m). */
    bajoElHombro: 0.1,
  },

  /** Cargar (TU-07): cada mano alzada sostiene su parte de lo suelto que agarra (lo agarrado repartido entre todas
   * las manos que lo tienen) con un resorte que lleva la mano a `sobreElHombro` (m) a `frecuencia` (rad/s). Pero cada
   * muñeco levanta a lo sumo `kilos` entre las dos manos: un huacal de 8 kg lo levantan dos, uno solo lo arrastra. */
  cargar: { kilos: 5, sobreElHombro: 0.2, frecuencia: 6 },

  /** De la mano (TU-07): colgado de la mano del compañero, si su pelvis queda `desnivel` más arriba que la propia,
   * sube hacia ella: la pelvis va a quedar `bajoLaMano` por debajo de la mano que lo tiene (m, m/s²). */
  deLaMano: { desnivel: 0.5, bajoLaMano: 0.6, aceleracionMaxima: 16 },

  /** Lanzar (TU-07): lo que se suelta en el aire hasta `ventana` segundos después de saltar sale con esta velocidad
   * hacia adelante y hacia arriba (m/s), con un tope de impulso (N·s): lo pesado vuela menos. */
  lanzar: { ventana: 0.6, adelante: 4.5, arriba: 2.5, impulsoMaximo: 30 },

  /** Trepar (TU-06): colgado de un borde con las dos manos, `avanzar` lo sube. Es una fuerza en el tronco (un
   * resorte hacia un punto, que además aguanta el peso), como la de andar, y las piernas patalean. */
  trepar: {
    /** Para saber si lo agarrado es un borde: dos rayos hacia abajo, a `tanteo` más adelante del agarre, que
     * arrancan `sobreElAgarre` más arriba y llegan hasta `bajoElAgarre` más abajo; tienen que encontrar arriba un
     * piso parejo (no más de `desnivel` entre los dos). Si la mano agarró la cara de la pared, el borde puede quedar
     * hasta `sobreElAgarre` más arriba: igual sube (m). */
    tanteo: [0.15, 0.35],
    desnivel: 0.1,
    sobreElAgarre: 0.8,
    bajoElAgarre: 0.3,
    /** El resorte que lleva la pelvis: frecuencia (rad/s), amortiguación (1 = crítica) y tope (m/s²). */
    frecuencia: 7,
    amortiguacion: 1,
    aceleracionMaxima: 22,
    /** Izarse: la pelvis va a quedar `bajoElAgarre` por debajo de las manos y `atras` de ellas; cuando llega a
     * `soltar` por debajo de las manos, las suelta y se encarama (m). */
    izarse: { bajoElAgarre: 0.1, atras: 0.25, soltar: 0.35 },
    /** Encaramarse: la pelvis sube a `sobreElBorde` por encima del borde, pegada a la pared (`atras` del agarre);
     * pasado `pasar` por encima del borde, avanza hasta `adelante` del agarre (m). */
    encaramarse: { sobreElBorde: 0.6, atras: 0.1, pasar: 0.1, adelante: 0.5 },
    /** Con la pelvis tanto por encima del borde, tanto más adentro que el agarre y suelo bajo los pies, ya está
     * arriba de pie (m). */
    arriba: 0.3,
    adentro: 0.3,
    /** Si en este tiempo no llegó arriba, se larga (s). */
    plazo: 3,
    /** Al trepar el torso se inclina hacia adelante, sobre el borde (rad). */
    inclinar: 0.4,
    /** Las patadas contra la pared: ciclos por segundo y ángulos de cadera y rodilla (rad). */
    patada: { ritmo: 2.2, cadera: 0.7, rodilla: 1.2 },
    /** Colgado de las manos: los brazos apuntan casi derecho arriba y las piernas cuelgan apenas dobladas (rad). */
    colgado: { elevacion: 1.35, cadera: -0.2, rodilla: 0.3 },
  },

  /** Andar: fuerza horizontal en la pelvis hacia la velocidad deseada (solo con los pies en el suelo). */
  andar: {
    velocidad: 1.6,
    /** Qué tan rápido alcanza la velocidad deseada (1/s). */
    respuesta: 8,
    /** Tope de la aceleración horizontal (m/s²). */
    aceleracionMaxima: 9,
    /** Velocidad de giro con `girar` = 1 (rad/s). */
    giro: 2.6,
    /** El `girar` más grande que acepta: las teclas y la palanca llegan a 1; el mouse en primera persona, a esto. */
    giroMaximo: 3,
  },

  /** Paso: las piernas se mueven con motores de posición en caderas y rodillas, al ritmo de la velocidad real. */
  paso: {
    /** Distancia que avanza el muñeco en un ciclo completo de dos pasos (m). */
    zancada: 0.62,
    /** Ritmo mínimo para dar pasitos al girar en el lugar (ciclos por segundo con girar = 1). */
    ritmoGiro: 1.4,
    /** Ángulo máximo de la cadera hacia adelante y atrás (rad). */
    cadera: 0.55,
    /** Cuánto dobla la rodilla la pierna que va por el aire (rad). */
    rodilla: 0.9,
    /** Velocidad a la que el paso llega a su amplitud completa (m/s). */
    velocidadPlena: 1,
    /** Motores (modelo de fuerza): rigidez en N·m/rad y amortiguación en N·m·s/rad. */
    rigidez: 220,
    amortiguacionMotor: 14,
  },

  /** Saltar (TU-04): un impulso hacia arriba a todo el cuerpo, solo de pie y con los pies en el suelo. */
  saltar: {
    /** Velocidad hacia arriba que gana cada parte (m/s): medio metro de salto. */
    velocidad: 3.2,
    /** Espera entre un aterrizaje y el salto siguiente (s). */
    espera: 0.3,
    /** En el aire encoge las piernas: cadera hacia adelante y rodilla doblada (rad). */
    cadera: -0.75,
    rodilla: 1.4,
    /** Tiempo sin suelo bajo los pies para pasar a «en el aire» sin haber saltado (s). */
    sinSuelo: 0.1,
  },

  /** Caer (TU-04): pasado cierto límite el muñeco se afloja y cae como un trapo. */
  caer: {
    /** Inclinación del torso a partir de la cual ya no se puede sostener (rad). */
    inclinacion: 0.95,
    /** Cambio de la velocidad del centro de masa en un solo paso que cuenta como golpe fuerte (m/s). */
    golpe: 3.2,
    /** Velocidad de bajada al tocar el suelo que cuenta como caída de lo alto (m/s): más de unos 80 cm. */
    aterrizaje: 4.3,
    /** Cuánto tarda en aflojarse del todo (s). */
    aflojar: 0.25,
  },

  /** Levantarse (TU-04): tras un rato quieto en el suelo, recupera la firmeza de a poco y se endereza solo. */
  levantarse: {
    /** Cuánto tiene que estar quieto en el suelo antes de levantarse (s). */
    quietud: 1,
    /** Por debajo de esta velocidad del centro de masa cuenta como quieto (m/s). */
    velocidadQuieto: 0.3,
    /** Cuánto tarda la firmeza en volver de 0 a 1 (s). */
    duracion: 1.1,
    /** Inclinación por debajo de la cual ya está de pie (rad). */
    derecho: 0.3,
    /** Si en este tiempo no quedó derecho, se vuelve a aflojar y lo intenta de nuevo (s). */
    intento: 3.5,
  },

  /** Rozamiento de pies, manos y cuerpo. Los pies agarran poco: el peso lo carga la suspensión. */
  rozamiento: { pie: 0.6, cuerpo: 0.4 },

  /** Amortiguación general de cada cuerpo, para que el trapo no tiemble. */
  amortiguacion: { lineal: 0.05, angular: 0.6 },
} as const;
