// pnpm prueba:arreglos — revisa en Chromium sin ventana tres arreglos de UX que salieron de jugar una partida
// completa de a dos (con `pnpm dev` corriendo, o URL_JUEGO=https://… contra otra dirección):
//
//   1. el cartel del nivel («00 · El patio · Tegucigalpa, Honduras») ya no cae encima de la hoja de la misión en un
//      teléfono (Pixel 7): antes se leían los dos textos uno sobre el otro;
//   2. el aviso «Haz clic para mirar con el mouse» se va solo a los pocos segundos de jugar: antes se quedaba en el
//      centro de la pantalla partida todo el tiempo si nadie hacía clic (dos jugadores en el teclado);
//   3. la pausa entra entera en una computadora de 720 px de alto (y en 1366×650, una laptop con la barra del
//      navegador): antes «Cómo jugar» y «Salir al menú» quedaban debajo, fuera de la vista.
//
// Guarda las imágenes de «después» en docs/capturas/ (las de «antes» ya están ahí). Falla si alguno no se cumple.
import { mkdir } from "node:fs/promises";
import { chromium, devices } from "playwright";

const BASE = (process.env.URL_JUEGO ?? "http://localhost:5173").replace(/\/$/, "");
const SALIDA = "docs/capturas";
const ARGS = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"];
const PATIO = "/?escena=nivel&nivel=patio&jugar";
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const fallas = [];
const revisar = (ok, mensaje) => {
  console.log(`  ${ok ? "✓" : "✗"} ${mensaje}`);
  if (!ok) fallas.push(mensaje);
};

async function abrir(navegador, opciones, ruta) {
  const contexto = await navegador.newContext(opciones);
  const pagina = await contexto.newPage();
  pagina.on("pageerror", (e) => fallas.push(`error en la página: ${e.message}`));
  await pagina.goto(`${BASE}${ruta}`);
  await pagina.waitForFunction(() => window.__tuerce?.listo === true, null, { timeout: 90_000 });
  return { contexto, pagina };
}

await mkdir(SALIDA, { recursive: true });
const navegador = await chromium.launch({ args: ARGS });
try {
  // 1. El cartel del nivel en el teléfono
  console.log("· 1. el cartel del nivel en un teléfono");
  {
    const { contexto, pagina } = await abrir(navegador, { ...devices["Pixel 7"], deviceScaleFactor: 1 }, PATIO);
    // El cartel se ve entero entre los pasos 40 y 250 de juego
    await pagina.waitForFunction(() => window.__tuerce.pasosTotales > 120, null, { timeout: 60_000 });
    const cajas = await pagina.evaluate(() => {
      const caja = (s) => {
        const r = document.querySelector(s)?.getBoundingClientRect();
        return r && { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
      };
      return { cartel: caja(".cartel-nivel"), mision: caja(".mision") };
    });
    const { cartel, mision } = cajas;
    revisar(Boolean(cartel && mision), "se ven el cartel y la hoja de la misión");
    if (cartel && mision) {
      const seEnciman =
        cartel.left < mision.right &&
        mision.left < cartel.right &&
        cartel.top < mision.bottom &&
        mision.top < cartel.bottom;
      revisar(
        !seEnciman,
        `el cartel (arriba ${Math.round(cartel.top)}) queda debajo de la hoja (abajo ${Math.round(mision.bottom)})`,
      );
    }
    await pagina.screenshot({ path: `${SALIDA}/1-cartel-movil-despues.png` });
    await contexto.close();
  }

  // 2. El aviso del mouse
  console.log("· 2. el aviso del mouse se va solo");
  {
    const { contexto, pagina } = await abrir(navegador, { viewport: { width: 1280, height: 720 } }, PATIO);
    const seVe = () =>
      pagina.evaluate(() => {
        const a = document.querySelector(".raton-aviso");
        return Boolean(a && !a.classList.contains("oculto"));
      });
    await dormir(1500);
    revisar(await seVe(), "al empezar a jugar se ve el aviso");
    // Los dos caminan con el teclado, sin tocar el mouse, más de 8 s
    await pagina.keyboard.down("KeyW");
    await pagina.keyboard.down("ArrowUp");
    await dormir(4000);
    await pagina.keyboard.up("KeyW");
    await pagina.keyboard.up("ArrowUp");
    await dormir(6000);
    revisar(!(await seVe()), "a los 10 s, sin que nadie haga clic, ya no está");
    // Pausa y vuelta: no reaparece
    await pagina.keyboard.press("Escape");
    await dormir(400);
    await pagina.keyboard.press("Escape");
    await dormir(1500);
    revisar(!(await seVe()), "después de una pausa no vuelve");
    await pagina.screenshot({ path: `${SALIDA}/2-aviso-raton-despues.png` });
    await contexto.close();
  }

  // 3. La pausa en pantallas de computadora
  console.log("· 3. la pausa entra entera en una computadora");
  for (const [ancho, alto] of [
    [1280, 720],
    [1366, 650],
  ]) {
    const { contexto, pagina } = await abrir(navegador, { viewport: { width: ancho, height: alto } }, PATIO);
    await dormir(1000);
    await pagina.keyboard.press("Escape");
    await pagina.locator(".menu-panel.pausa").waitFor({ state: "visible" });
    await dormir(400);
    const medida = await pagina.evaluate(() => {
      const panel = document.querySelector(".menu-capa .menu-panel");
      const salir = [...panel.querySelectorAll("button")].find((b) => b.textContent.includes("Salir al menú"));
      const r = salir.getBoundingClientRect();
      const p = panel.getBoundingClientRect();
      return {
        alto: panel.scrollHeight,
        cabe: panel.scrollHeight <= panel.clientHeight + 1,
        salir: r.bottom <= p.bottom && r.bottom <= innerHeight,
      };
    });
    revisar(medida.cabe && medida.salir, `${ancho}×${alto}: la pausa mide ${medida.alto} px y «Salir al menú» se ve`);
    if (ancho === 1280) await pagina.screenshot({ path: `${SALIDA}/3-pausa-720p-despues.png` });
    await contexto.close();
  }
} finally {
  await navegador.close();
}
if (fallas.length) {
  console.error(`\nFalló:\n${fallas.map((f) => `  - ${f}`).join("\n")}`);
  process.exit(1);
}
console.log("\nListo: los tres arreglos se ven en el navegador.");
