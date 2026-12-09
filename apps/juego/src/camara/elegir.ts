// Qué cámara usa una escena de dos: primera persona (lo de siempre) o la cámara de los dos de antes, con
// `&camara=clasica` en la dirección.
import type { Controles } from "../entrada/mandos";
import type { MallaMuneco, Muneco } from "../muneco";
import type { CamaraDeDos } from "./camara";
import type { EspacioDeLosOjos } from "./ojos";
import { crearPrimeraPersona, type PrimeraPersona } from "./primera-persona";

export interface CamaraElegida {
  readonly camaraDeDos: CamaraDeDos;
  /** La primera persona, si es la elegida. */
  readonly primera: PrimeraPersona | undefined;
}

export function elegirCamara(
  parametros: URLSearchParams,
  jugadores: readonly [{ muneco: Muneco; malla: MallaMuneco }, { muneco: Muneco; malla: MallaMuneco }],
  clasica: () => CamaraDeDos,
  /** Para que los ojos no se metan en las paredes (`espacioDeLosOjos`). */
  espacio?: EspacioDeLosOjos,
): CamaraElegida {
  if (parametros.get("camara") === "clasica") return { camaraDeDos: clasica(), primera: undefined };
  const ojo = ({ muneco, malla }: { muneco: Muneco; malla: MallaMuneco }) => ({
    cabeza: malla.cabeza,
    rumbo: () => muneco.rumbo,
    cuerpo: malla.grupo,
    tronco: malla.tronco,
    tirado: () => muneco.estado === "caido" || muneco.estado === "levantandose",
  });
  const primera = crearPrimeraPersona([ojo(jugadores[0]), ojo(jugadores[1])], espacio ? { espacio } : {});
  return { camaraDeDos: primera, primera };
}

/** En cada cuadro: la mira solo mientras se juega, y el mouse sube y baja la mirada de su jugador. Sin primera persona no se atrapa nunca; fuera del
 * juego (menú, pausa, panel) se suelta. */
export function mirarConElRaton(primera: PrimeraPersona | undefined, controles: Controles, atienden: boolean) {
  primera?.mostrarMira(atienden);
  const raton = controles.raton;
  if (!raton) return;
  raton.usar(primera === undefined ? "apagado" : atienden ? "jugando" : "quieto");
  const radianes = raton.cabeceo();
  if (primera && radianes !== 0) primera.cabecear(primera.delRaton, radianes);
}
