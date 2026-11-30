// La imagen realista: cielo con sol y nubes, luz de día con sombras de verdad, bruma azulada en lugar de la niebla
// blanca, colores de verdad en cada material y un terreno alrededor del nivel (cerros, valle) para que en primera
// persona no se mire al vacío. Se pone sobre cualquier escena ya armada, sin que la escena sepa: `main.ts` la llama
// después de crear la escena y en cada cuadro antes de dibujar. Con `?imagen=niebla` no se pone (la de antes).
//
// Los colores salen del nombre de cada material (los pone quien lo crea: «suelo-pasto», «corteza», «tela»…). Lo
// que no está en la tabla y es gris se entibia, así nada queda en blanco y negro. Los pañuelos no se tocan.
import * as THREE from "three";
import { Sky } from "three/examples/jsm/objects/Sky.js";
import { crearAzar } from "./ruido";
import type { Suelo } from "./suelos";

/** Color de verdad (albedo, en sRGB) de cada suelo y de lo que no es suelo. */
const SUELOS: Readonly<Record<Suelo | "corte", number>> = {
  tierra: 0x9a7552,
  pinocha: 0x8c6a45,
  empedrado: 0x9c968c,
  piedra: 0x6f6a64,
  sillar: 0xb8a684,
  pasto: 0x6f9a45,
  hojarasca: 0x86683e,
  grava: 0x9a9488,
  arena: 0xd8c49a,
  corte: 0x7a5c40,
};
const MATERIALES: Readonly<Record<string, { color: number; aspereza?: number; metal?: number }>> = {
  // Lo construido de los niveles (paredes, cajas, techos): adobe y madera pintada
  corteza: { color: 0x6b4c32 },
  lejana: { color: 0xa89c8a },
  suelo: { color: 0x58783a },
  "recorte-rama": { color: 0x3f6b2e },
  "recorte-abeto": { color: 0x355c2c },
  "recorte-hojas": { color: 0x4d7a32 },
  agua: { color: 0x3f7f8c, aspereza: 0.08 },
  vidrio: { color: 0xbfd6dc, aspereza: 0.05 },
  hierro: { color: 0x5d5f63, aspereza: 0.45, metal: 0.8 },
  plata: { color: 0xc9cbd0, aspereza: 0.3, metal: 1 },
  dorado: { color: 0xd4a640, aspereza: 0.3, metal: 1 },
  dorada: { color: 0xd4a640, aspereza: 0.3, metal: 1 },
  jade: { color: 0x3f8f6a, aspereza: 0.35 },
  "jade-labrado": { color: 0x3f8f6a, aspereza: 0.4 },
  piedra: { color: 0x8a847a },
  empedrado: { color: 0x6a6157 },
  hueso: { color: 0xe6dcc4 },
  cera: { color: 0xeee2c0 },
  papel: { color: 0xece6d6 },
  guineo: { color: 0xe0c040 },
  cafe: { color: 0x5b3a22 },
  orquidea: { color: 0xc87ab8 },
  soga: { color: 0xa98a5c },
  mecate: { color: 0xa98a5c },
  cuerdas: { color: 0xa98a5c },
  sal: { color: 0xf2f0ea },
  salar: { color: 0xf0ede4 },
  cerros: { color: 0x6c8456 },
};
/** Los muñecos son de costal: la tela con pelusa (la de los muñecos y sus prendas) se vuelve yute claro. */
const COSTAL = 0xa4835a;
/** Materiales que son niebla pintada: con cielo de verdad sobran. */
const NIEBLA_PINTADA = new Set(["niebla", "velo", "primer-plano"]);

export interface OpcionesRealista {
  /** De dónde viene el sol (dirección, no hace falta que mida 1). */
  sol?: THREE.Vector3Like;
  /** Qué tan espesa es la bruma (FogExp2). */
  bruma?: number;
  /** Sombras de verdad (mapas de sombra). Cuestan: en teléfonos van apagadas. */
  sombras?: boolean;
  /** Si ahora es de noche (la Noche de tuerce puede llegar a mitad de partida, en línea con la foto del anfitrión):
   * de noche no hay cielo de día ni su luz, y la bruma toma el color del fondo que pone la noche. */
  deNoche?: () => boolean;
  /** Sin tarjeta de video: sin el mapa de luz del cielo (calcularlo traba el arranque), sin nubes y con menos
   * árboles; la luz del cielo la pone la luz hemisférica. */
  ligera?: boolean;
}

/** Cómo termina la imagen realista (src/imagen/post.ts): tono de cine, casi sin grano, viñeta suave, sin bruma de
 * sol pintada (el cielo ya tiene sol). */
export const IMAGEN_REALISTA = { exposicion: 0.72, grano: 0.018, vineta: 0.22, bruma: 0 } as const;

export interface Realista {
  /** Antes de dibujar cada cuadro: el sol y su sombra siguen a la cámara y el cielo a sus nubes. */
  cuadro(camara: THREE.Camera, otra?: THREE.Camera): void;
}

const ARRIBA = new THREE.Vector3(0, 1, 0);
/** Cuánto más adelante de la cámara queda el centro de la sombra (m). */
const ADELANTE_DE_LA_SOMBRA = 10;
/** Hasta dónde ven las cámaras: la caja del cielo (380 m de lado) entra entera. */
const LEJOS = 400;
const BRUMA = 0x9fb4c8;

/** Lo que parece gris (sin color propio): se puede entibiar sin pisar un color elegido. */
function esGris(c: THREE.Color): boolean {
  return Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b) < 0.06;
}

/** Le da color de verdad a un material, una sola vez. */
function colorear(m: THREE.Material, hechos: WeakSet<THREE.Material>) {
  if (hechos.has(m)) return;
  hechos.add(m);
  if (!(m instanceof THREE.MeshStandardMaterial)) return;
  const nombre = m.name;
  if (nombre.startsWith("panuelo")) return;
  const suelo = /^suelo-([a-z]+)(-costado)?$/.exec(nombre);
  if (suelo) {
    const cual = (suelo[2] ? "corte" : suelo[1]) as Suelo | "corte";
    const albedo = SUELOS[cual] ?? SUELOS.tierra;
    // Las texturas de los suelos son grises claras: el color se multiplica, así que va un poco más claro
    m.color.setHex(albedo).multiplyScalar(1.7);
    m.envMapIntensity = 0.6;
    return;
  }
  if (nombre === "tela" && m instanceof THREE.MeshPhysicalMaterial) {
    m.color.setHex(COSTAL);
    m.sheenColor.setHex(0xd8c09a);
    m.envMapIntensity = 0.5;
    return;
  }
  if (nombre === "tela" || nombre === "honda") {
    // Lo construido de los niveles: revoque pintado, sin el tejido de costal (que en una pared parece una lona)
    m.map = null;
    m.bumpMap = null;
    m.roughnessMap = null;
    m.roughness = 0.92;
    m.color.setHex(nombre === "tela" ? 0x8c7b62 : 0x3e352d);
    m.needsUpdate = true;
    return;
  }
  const dato = MATERIALES[nombre];
  if (dato) {
    m.color.setHex(dato.color);
    if (dato.aspereza !== undefined) m.roughness = dato.aspereza;
    if (dato.metal !== undefined) m.metalness = dato.metal;
    if (m.map && nombre !== "agua") m.color.multiplyScalar(1.5);
    return;
  }
  // Lo claro sin nombre conocido es la base de colores por vértice o por instancia: se deja como está
  if (esGris(m.color) && m.color.r < 0.3) {
    // Gris oscuro sin nombre conocido (una silueta: madera, trastos): madera vieja, más clara que la silueta
    const luz = THREE.MathUtils.clamp(m.color.r * 1.9 + 0.12, 0.25, 0.6);
    m.color.setRGB(luz * 1.0, luz * 0.86, luz * 0.68, THREE.SRGBColorSpace);
  }
}

/** La altura del terreno en (x, z), medidos desde su centro: bajo y parejo cerca del nivel (que queda en una loma) y
 * con cerros hacia el horizonte. `h` es la ondulación sola, para el color. */
function formaDelTerreno(semilla: number): (x: number, z: number) => { y: number; h: number } {
  const azar = crearAzar(semilla);
  const ondas = Array.from({ length: 6 }, (_, i) => ({
    fx: (azar() - 0.5) * 0.03 * (i + 1),
    fz: (azar() - 0.5) * 0.03 * (i + 1),
    fase: azar() * Math.PI * 2,
    alto: 14 / (i + 1),
  }));
  return (x, z) => {
    let h = 0;
    for (const o of ondas) h += Math.sin(x * o.fx + z * o.fz + o.fase) * o.alto;
    const subir = THREE.MathUtils.smoothstep(Math.hypot(x / 1.4, z), 40, 320);
    return { y: h * (0.25 + subir) + subir * subir * 90, h };
  };
}

function crearTerreno(
  centro: THREE.Vector3,
  abajo: number,
  altura: (x: number, z: number) => { y: number; h: number },
): THREE.Mesh {
  const lado = 900;
  const geometria = new THREE.PlaneGeometry(lado, lado, 120, 120).rotateX(-Math.PI / 2);
  const pos = geometria.getAttribute("position");
  const colores = new Float32Array(pos.count * 3);
  const pasto = new THREE.Color(0x48682e);
  const seco = new THREE.Color(0x6c7240);
  const roca = new THREE.Color(0x7c776c);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const { y, h } = altura(pos.getX(i), pos.getZ(i));
    pos.setY(i, y);
    c.copy(pasto).lerp(seco, THREE.MathUtils.clamp(0.5 + h / 30, 0, 1));
    c.lerp(roca, THREE.MathUtils.smoothstep(y, 50, 110));
    colores.set([c.r, c.g, c.b], i * 3);
  }
  geometria.setAttribute("color", new THREE.BufferAttribute(colores, 3));
  geometria.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({ name: "terreno", vertexColors: true, roughness: 1, metalness: 0 });
  const terreno = new THREE.Mesh(geometria, material);
  terreno.name = "terreno";
  terreno.position.set(centro.x, abajo, centro.z);
  terreno.receiveShadow = true;
  return terreno;
}

/** Arbolitos sueltos en el terreno, lejos del nivel: un solo dibujo para todos. Van sobre la misma fórmula que el
 * terreno (sin tirar rayos contra sus 29 mil triángulos), un poco hundidos por si la malla queda más baja. */
function crearArboleda(
  terreno: THREE.Mesh,
  altura: (x: number, z: number) => { y: number },
  limites: THREE.Box3,
  semilla: number,
  cuantos: number,
): THREE.InstancedMesh {
  const copa = new THREE.ConeGeometry(1.6, 5.5, 7).translate(0, 4.2, 0);
  const tronco = new THREE.CylinderGeometry(0.22, 0.3, 2.4, 6).translate(0, 0.4, 0);
  const geometria = juntarGeometrias(copa, tronco);
  const material = new THREE.MeshStandardMaterial({ name: "arboleda", vertexColors: true, roughness: 1 });
  const arboles = new THREE.InstancedMesh(geometria, material, cuantos);
  arboles.name = "arboleda";
  const azar = crearAzar(semilla + 7);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  const lejos = limites.clone().expandByScalar(14);
  const medio = (limites.min.y + limites.max.y) / 2;
  let n = 0;
  for (let i = 0; i < cuantos * 4 && n < cuantos; i++) {
    const angulo = azar() * Math.PI * 2;
    const r = 30 + azar() ** 0.7 * 320;
    const x = Math.cos(angulo) * r * 1.4;
    const z = Math.sin(angulo) * r;
    const escala = 0.7 + azar() * 1.1;
    const giro = azar() * Math.PI * 2;
    const alto = 0.8 + azar() * 0.6;
    if (lejos.containsPoint(p.set(terreno.position.x + x, medio, terreno.position.z + z))) continue;
    const { y } = altura(x, z);
    if (y > 80) continue;
    p.set(terreno.position.x + x, terreno.position.y + y - 0.6, terreno.position.z + z);
    q.setFromAxisAngle(ARRIBA, giro);
    s.set(escala, escala * alto, escala);
    m.compose(p, q, s);
    arboles.setMatrixAt(n++, m);
  }
  arboles.count = n;
  arboles.castShadow = false;
  arboles.receiveShadow = true;
  return arboles;
}

/** Dos geometrías en una, con color por vértice: la primera verde (copa), la segunda café (tronco). */
function juntarGeometrias(copa: THREE.BufferGeometry, tronco: THREE.BufferGeometry): THREE.BufferGeometry {
  const partes = [
    { g: copa.toNonIndexed(), color: new THREE.Color(0x2f5226) },
    { g: tronco.toNonIndexed(), color: new THREE.Color(0x5a4030) },
  ];
  const posiciones: number[] = [];
  const normales: number[] = [];
  const colores: number[] = [];
  for (const { g, color } of partes) {
    g.computeVertexNormals();
    const p = g.getAttribute("position");
    const n = g.getAttribute("normal");
    for (let i = 0; i < p.count; i++) {
      posiciones.push(p.getX(i), p.getY(i), p.getZ(i));
      normales.push(n.getX(i), n.getY(i), n.getZ(i));
      colores.push(color.r, color.g, color.b);
    }
  }
  const salida = new THREE.BufferGeometry();
  salida.setAttribute("position", new THREE.Float32BufferAttribute(posiciones, 3));
  salida.setAttribute("normal", new THREE.Float32BufferAttribute(normales, 3));
  salida.setAttribute("color", new THREE.Float32BufferAttribute(colores, 3));
  return salida;
}

/** El cielo es una caja alrededor de la cámara: la cámara tiene que ver hasta sus paredes. */
function verHastaElCielo(c: THREE.Camera) {
  if (c instanceof THREE.PerspectiveCamera && c.far < LEJOS) {
    c.far = LEJOS;
    c.updateProjectionMatrix();
  }
}

/** El mapa de luz del cielo sin nubes (PMREM), para los reflejos y la luz difusa de todos los materiales. */
function mapaDelCielo(pintor: THREE.WebGLRenderer, u: Record<string, THREE.IUniform>): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(pintor);
  const soloCielo = new THREE.Scene();
  const copia = new Sky();
  copia.scale.setScalar(100);
  const uc = copia.material.uniforms as Record<string, THREE.IUniform>;
  for (const [k, v] of Object.entries(u)) {
    const destino = uc[k];
    if (destino) destino.value = v.value instanceof THREE.Vector3 ? v.value.clone() : v.value;
  }
  const sinNubes = uc.cloudCoverage;
  if (sinNubes) sinNubes.value = 0;
  soloCielo.add(copia);
  const textura = pmrem.fromScene(soloCielo, 0.04).texture;
  pmrem.dispose();
  return textura;
}

/** Pone la imagen realista sobre una escena ya armada. */
export function hacerRealista(
  pintor: THREE.WebGLRenderer,
  escena: THREE.Scene,
  opciones: OpcionesRealista = {},
): Realista {
  const haciaElSol = new THREE.Vector3().copy(opciones.sol ?? { x: -0.4, y: 0.62, z: -0.65 }).normalize();
  const conSombras = opciones.sombras ?? true;

  // Lo que ya había: los límites del nivel (sin la niebla pintada) para poner el terreno debajo
  const limites = new THREE.Box3();
  const caja = new THREE.Box3();
  escena.updateMatrixWorld(true);
  escena.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || !o.visible) return;
    const nombre = (Array.isArray(o.material) ? o.material[0] : o.material)?.name ?? "";
    if (NIEBLA_PINTADA.has(nombre) || nombre === "lejana") return;
    o.geometry.computeBoundingBox();
    if (!o.geometry.boundingBox) return;
    caja.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
    // Lo enorme (el suelo de 120 m de los claros) cuenta igual: el terreno va debajo de todo
    limites.union(caja);
  });
  if (limites.isEmpty()) limites.set(new THREE.Vector3(-10, 0, -10), new THREE.Vector3(10, 2, 10));
  const centro = limites.getCenter(new THREE.Vector3());

  // El cielo (dispersión de la atmósfera, con nubes) y la bruma del mismo color que el horizonte
  const cielo = new Sky();
  cielo.name = "cielo";
  cielo.scale.setScalar(380);
  cielo.frustumCulled = false;
  const u = cielo.material.uniforms as Record<string, THREE.IUniform>;
  const valor = (nombre: string, v: number) => {
    const uniforme = u[nombre];
    if (uniforme) uniforme.value = v;
  };
  valor("turbidity", 4);
  valor("rayleigh", 1.4);
  valor("mieCoefficient", 0.004);
  valor("mieDirectionalG", 0.82);
  valor("cloudCoverage", 0.45);
  valor("cloudDensity", 0.5);
  u.sunPosition?.value.copy(haciaElSol);
  escena.add(cielo);
  escena.background = new THREE.Color(BRUMA);
  const bruma = new THREE.FogExp2(BRUMA, opciones.bruma ?? 0.0065);
  escena.fog = bruma;

  const ligera = opciones.ligera ?? false;
  if (ligera) valor("cloudCoverage", 0);
  // La luz que viene del cielo en todos los materiales (reflejos y luz difusa): un mapa del cielo sin nubes
  const ambiente = ligera ? null : mapaDelCielo(pintor, u);
  escena.environment = ambiente;
  escena.environmentIntensity = 0.25;

  // Las luces de la escena: el cielo y el sol de verdad (las de antes eran para siluetas en la niebla)
  let sol: THREE.DirectionalLight | undefined;
  escena.traverse((o) => {
    if (o instanceof THREE.HemisphereLight) {
      o.color.setHex(0xbcd4ee);
      o.groundColor.setHex(0x6b5a44);
      o.intensity = ligera ? 0.6 : 0.25;
    } else if (o instanceof THREE.DirectionalLight) {
      if (!sol) {
        sol = o;
        o.color.setHex(0xfff0d8);
        o.intensity = 1.45;
      } else {
        o.intensity = 0.15;
      }
    }
  });
  if (!sol) {
    sol = new THREE.DirectionalLight(0xfff0d8, 1.45);
    escena.add(sol);
  }
  const elSol = sol;
  escena.add(elSol.target);
  if (conSombras) {
    pintor.shadowMap.enabled = true;
    pintor.shadowMap.type = THREE.PCFShadowMap;
    // Una sombra por cuadro: con la pantalla partida la escena se dibuja dos veces y la sombra sería la misma
    pintor.shadowMap.autoUpdate = false;
    elSol.castShadow = true;
    elSol.shadow.mapSize.set(2048, 2048);
    const s = elSol.shadow.camera;
    s.left = -22;
    s.right = 22;
    s.top = 22;
    s.bottom = -22;
    s.near = 1;
    s.far = 120;
    s.layers.enableAll();
    s.updateProjectionMatrix();
    elSol.shadow.bias = -0.0004;
    elSol.shadow.normalBias = 0.03;
  }

  // El mundo alrededor: el terreno bajo el nivel y árboles lejos
  const abajo = limites.min.y - 30;
  const altura = formaDelTerreno(3);
  const terreno = crearTerreno(centro, abajo, altura);
  escena.add(terreno);
  const arboleda = crearArboleda(terreno, altura, limites, 3, ligera ? 150 : 700);
  escena.add(arboleda);

  // Colores de verdad y sombras en todo lo que hay (y en lo que aparece después: prendas, piezas que se suman)
  const hechos = new WeakSet<THREE.Material>([terreno.material, arboleda.material].flat());
  const repasar = () => {
    escena.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const materiales = Array.isArray(o.material) ? o.material : [o.material];
      const primero = materiales[0] as THREE.Material | undefined;
      if (primero && NIEBLA_PINTADA.has(primero.name)) {
        o.visible = false;
        return;
      }
      // Las rocas comparten el material de lo construido: llevan el suyo, de piedra
      if (o.name === "roca" && primero instanceof THREE.MeshStandardMaterial && !hechos.has(primero)) {
        hechos.add(primero);
        // Sin coordenadas de textura (crearRoca las borra): la textura del tejido daría un solo texel oscuro
        primero.map = null;
        primero.bumpMap = null;
        primero.roughnessMap = null;
        primero.roughness = 0.9;
        primero.color.setHex(0x7a7266);
        primero.needsUpdate = true;
      }
      for (const m of materiales) colorear(m, hechos);
      if (o === terreno || o instanceof THREE.InstancedMesh || o.name === "cielo") return;
      const transparente = primero?.transparent === true && primero.name !== "agua";
      o.castShadow = conSombras && !transparente && primero?.name !== "sombra";
      o.receiveShadow = conSombras && primero?.name !== "sombra";
    });
  };
  repasar();

  let cuadros = 0;
  let deNoche = false;
  const medio = new THREE.Vector3();
  const adelante = new THREE.Vector3();
  const reloj = performance.now();
  return {
    cuadro(camara, otra) {
      const noche = opciones.deNoche?.() ?? false;
      if (noche !== deNoche) {
        deNoche = noche;
        cielo.visible = !noche;
        escena.environment = noche ? null : ambiente;
        // De noche vuelve la niebla de siempre (lineal), así el nivel le pone sus distancias y las de la trampa (la
        // niebla espesa); de día, la bruma
        const fondo = escena.background instanceof THREE.Color ? escena.background : new THREE.Color(BRUMA);
        escena.fog = noche ? new THREE.Fog(fondo, 2.5, 16) : bruma;
      }
      if (conSombras) pintor.shadowMap.needsUpdate = true;
      if (++cuadros % 45 === 0) repasar();
      verHastaElCielo(camara);
      if (otra) verHastaElCielo(otra);
      cielo.position.copy(camara.position);
      const t = u.time;
      if (t) t.value = (performance.now() - reloj) / 1000;
      // La sombra cubre lo que se ve cerca: un cuadrado alrededor de la cámara (o de las dos), un poco adelante
      // Adelante de la cámara, donde se mira
      medio
        .copy(camara.getWorldDirection(adelante).setY(0).normalize().multiplyScalar(ADELANTE_DE_LA_SOMBRA))
        .add(camara.position);
      if (otra)
        medio.lerp(
          otra.getWorldDirection(adelante).setY(0).normalize().multiplyScalar(ADELANTE_DE_LA_SOMBRA).add(otra.position),
          0.5,
        );
      // La sombra se mueve de a texeles enteros: si no, sus bordes titilan al caminar
      const texel = 44 / elSol.shadow.mapSize.x;
      medio.set(
        Math.round(medio.x / texel) * texel,
        Math.round(medio.y / texel) * texel,
        Math.round(medio.z / texel) * texel,
      );
      elSol.target.position.copy(medio);
      elSol.position.copy(medio).addScaledVector(haciaElSol, 60);
    },
  };
}
