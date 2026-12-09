// pnpm prueba:camara — revisa en Chromium sin ventana que la cámara en primera persona no se meta en las cosas (con
// `pnpm dev` corriendo, o URL_JUEGO=https://… contra otra dirección). Son los bugs 4 y 6 de la lista del PR #82:
//
//   4. al caminar contra el portón del patio o contra un pino del tutorial, la textura tapaba media pantalla;
//   6. al entrar a El patio en la computadora, los dos veían solo el tejido del montón de trapos (la cámara empezaba
//      metida en él).
//
// Mide con `window.__tuerce.tapado(jugador)`: la parte de la vista que tapa algo a menos de 30 cm de la cámara
// (camara/tapado.ts). Falla si pasa del 10 %. Guarda las imágenes en docs/capturas/ con el sufijo de SUFIJO
// («despues» si no se dice; «antes» para sacar las de antes del arreglo con ESTRICTO=0, que no falla).
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";

const BASE = (process.env.URL_JUEGO ?? "http://localhost:5173").replace(/\/$/, "");
const SALIDA = "docs/capturas";
const SUFIJO = process.env.SUFIJO ?? "despues";
const ESTRICTO = process.env.ESTRICTO !== "0";
const TOPE = 0.1;
const ARGS = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"];
const VISTA = { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 };
const TECLAS = { adelante: "KeyW", izquierda: "KeyA", derecha: "KeyD" };
const fallas = [];
const revisar = (ok, mensaje) => {
  console.log(`  ${ok ? "✓" : "✗"} ${mensaje}`);
  if (!ok) fallas.push(mensaje);
};
const porciento = (x) => `${Math.round(x * 100)} %`;
const envolver = (a) => Math.atan2(Math.sin(a), Math.cos(a));

async function abrir(navegador, ruta) {
  const contexto = await navegador.newContext(VISTA);
  const pagina = await contexto.newPage();
  pagina.on("pageerror", (e) => fallas.push(`error en la página: ${e.message}`));
  await pagina.goto(`${BASE}${ruta}`);
  await pagina.waitForFunction(() => window.__tuerce?.listo === true, null, { timeout: 90_000 });
  return { contexto, pagina };
}

const pasos = (pagina) => pagina.evaluate(() => window.__tuerce.pasosTotales);
async function esperarPasos(pagina, n) {
  const hasta = (await pasos(pagina)) + n;
  await pagina.waitForFunction((h) => window.__tuerce.pasosTotales >= h, hasta, { timeout: 60_000, polling: 16 });
}

/** Mantiene apretadas solo estas teclas (las del jugador 1). */
async function teclas(pagina, apretadas, quiere) {
  for (const t of Object.values(TECLAS)) {
    const debe = quiere.includes(t);
    if (debe && !apretadas.has(t)) await pagina.keyboard.down(t);
    if (!debe && apretadas.has(t)) await pagina.keyboard.up(t);
    if (debe) apretadas.add(t);
    else apretadas.delete(t);
  }
}

/**
 * Lleva al rojo (WASD) hacia `meta` y sigue empujando contra lo que haya ahí durante `empujar` pasos. Mide lo tapado
 * de su vista cada pocos pasos desde que está a menos de `desde` m; devuelve lo peor.
 */
async function caminarContra(pagina, meta, foto, { desde = 1.2, empujar = 240, limite = 3000 } = {}) {
  const apretadas = new Set();
  let peor = 0;
  // La imagen del peor momento (o la del final, si nunca tapó nada)
  let imagen;
  let cerca = 0;
  const inicio = await pasos(pagina);
  while ((await pasos(pagina)) - inicio < limite && cerca < empujar) {
    const [j] = await pagina.evaluate(() => window.__tuerce.jugadores);
    const dx = meta.x - j.x;
    const dz = meta.z - j.z;
    const distancia = Math.hypot(dx, dz);
    const error = envolver(Math.atan2(dx, dz) - j.rumbo);
    const quiere = [];
    if (error > 0.15) quiere.push(TECLAS.izquierda);
    if (error < -0.15) quiere.push(TECLAS.derecha);
    if (Math.abs(error) < 0.6) quiere.push(TECLAS.adelante);
    await teclas(pagina, apretadas, quiere);
    await esperarPasos(pagina, 4);
    if (distancia < desde) {
      cerca += 4;
      const tapado = await pagina.evaluate(() => window.__tuerce.tapado(0));
      if (tapado > peor || !imagen) imagen = await pagina.screenshot();
      peor = Math.max(peor, tapado);
    }
  }
  await teclas(pagina, apretadas, []);
  if (peor === 0) imagen = await pagina.screenshot();
  if (imagen) await writeFile(foto, imagen);
  revisar(cerca >= empujar, `el rojo llegó a ${desde} m de (${meta.x}, ${meta.z})`);
  return peor;
}

await mkdir(SALIDA, { recursive: true });
const navegador = await chromium.launch({ args: ARGS });
try {
  // 6. Al entrar a El patio
  console.log("· 6. al entrar a El patio no se ve el tejido del montón de trapos");
  {
    const { contexto, pagina } = await abrir(navegador, "/?escena=nivel&nivel=patio&jugar");
    let peor = [0, 0];
    let imagen;
    let peorDeLosDos = -1;
    const inicio = await pasos(pagina);
    // Los primeros cinco segundos: tirados en el montón, y levantándose
    while ((await pasos(pagina)) - inicio < 300) {
      const t = await pagina.evaluate(() => [window.__tuerce.tapado(0), window.__tuerce.tapado(1)]);
      peor = [Math.max(peor[0], t[0]), Math.max(peor[1], t[1])];
      // La imagen del peor momento, después del fundido de la entrada (o la del segundo y medio, si nada tapó)
      const paso = (await pasos(pagina)) - inicio;
      if (paso > 60 && (t[0] + t[1] > peorDeLosDos || (peorDeLosDos === 0 && paso > 90 && paso < 100))) {
        imagen = await pagina.screenshot();
        peorDeLosDos = Math.max(peorDeLosDos, t[0] + t[1]);
      }
      await esperarPasos(pagina, 6);
    }
    if (imagen) await writeFile(`${SALIDA}/6-patio-entrada-${SUFIJO}.png`, imagen);
    revisar(peor[0] <= TOPE, `el rojo: lo más tapado al empezar es ${porciento(peor[0])}`);
    revisar(peor[1] <= TOPE, `el turquesa: lo más tapado al empezar es ${porciento(peor[1])}`);
    await contexto.close();
  }

  // 4a. Contra el portón (trabado hasta que alguien empuja la aldaba)
  console.log("· 4. caminar contra el portón del patio");
  {
    const { contexto, pagina } = await abrir(navegador, "/?escena=nivel&nivel=patio&jugar&punto=1");
    const peor = await caminarContra(pagina, { x: 2.3, z: -0.9 }, `${SALIDA}/4-porton-${SUFIJO}.png`);
    revisar(peor <= TOPE, `contra el portón: lo más tapado es ${porciento(peor)}`);
    await contexto.close();
  }

  // 4b. Contra un pino del tutorial
  console.log("· 4. caminar contra un pino del tutorial");
  {
    const { contexto, pagina } = await abrir(navegador, "/?escena=tutorial");
    const peor = await caminarContra(pagina, { x: -4.6, z: -2.8 }, `${SALIDA}/4-pino-${SUFIJO}.png`);
    revisar(peor <= TOPE, `contra el pino: lo más tapado es ${porciento(peor)}`);
    await contexto.close();
  }
} finally {
  await navegador.close();
}

if (fallas.length) {
  console.log(`\n${fallas.length} cosa(s) no se cumplen:\n- ${fallas.join("\n- ")}`);
  if (ESTRICTO) process.exit(1);
} else console.log("\nLa cámara en primera persona no se mete en las cosas.");
