// Cuánto de la vista de una cámara tapa algo pegado a ella: una rejilla de rayos desde la cámara, contra lo que se
// dibuja, cuenta cuántos chocan con algo más cerca que `cerca`. Lo usan las pruebas (en Node y en Chromium, por
// `window.__tuerce.tapado`) para medir si la primera persona se mete en una pared, un tronco o el montón de trapos.
//
// Los rayos respetan las capas de la cámara (así la cabeza propia, que no se dibuja, no cuenta) y el lado de cada
// material, igual que el dibujo: desde adentro de una caja de un solo lado no se ve la caja. Los velos (la cortina de
// niebla del fundido, que va pegada a la cámara) no cuentan: se ve a través.
import * as THREE from "three";

/** A esta distancia (m) o menos, lo que se ve es la textura de cerca, sin forma: eso es «tapar». */
export const CERCA_TAPA = 0.3;

export interface OpcionesTapado {
  /** Lo más lejos que cuenta como tapado (m). */
  readonly cerca?: number;
  /** Rayos por lado de la rejilla. */
  readonly rayos?: number;
  /** El ancho sobre el alto de lo que se ve de esta cámara (con la pantalla partida, la mitad del de la pantalla). */
  readonly aspecto?: number;
}

/** La parte de la vista (de 0 a 1) que tapa algo más cerca que `cerca`. */
export function vistaTapada(escena: THREE.Object3D, camara: THREE.PerspectiveCamera, opciones: OpcionesTapado = {}) {
  const cerca = opciones.cerca ?? CERCA_TAPA;
  const n = opciones.rayos ?? 16;
  // Una copia sin el corrimiento de la pantalla partida: cada mitad muestra el centro de su cámara
  const vista = camara.clone();
  vista.clearViewOffset();
  vista.aspect = opciones.aspecto ?? camara.aspect;
  vista.updateProjectionMatrix();
  vista.updateMatrixWorld(true);
  escena.updateMatrixWorld(true);
  const rayo = new THREE.Raycaster();
  rayo.layers.mask = camara.layers.mask;
  rayo.camera = vista;
  rayo.far = cerca;
  const punto = new THREE.Vector2();
  let tapados = 0;
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      punto.set(((i + 0.5) / n) * 2 - 1, ((j + 0.5) / n) * 2 - 1);
      rayo.setFromCamera(punto, vista);
      rayo.far = cerca / rayo.ray.direction.dot(vista.getWorldDirection(new THREE.Vector3()));
      const golpes = rayo.intersectObject(escena, true);
      if (golpes.some((g) => visible(g.object) && opaco(g.object))) tapados++;
    }
  return tapados / (n * n);
}

/** Si tapa lo de atrás: un velo casi transparente (la cortina de niebla del fundido, la bruma) no tapa. */
function opaco(o: THREE.Object3D): boolean {
  if (!(o instanceof THREE.Mesh)) return true;
  const materiales: THREE.Material[] = Array.isArray(o.material) ? o.material : [o.material];
  return materiales.some((m) => m.depthTest && (!m.transparent || m.opacity >= 0.9));
}

/** Si el objeto se dibuja: él y todos los de arriba visibles. */
function visible(o: THREE.Object3D | null): boolean {
  for (let x = o; x; x = x.parent) if (!x.visible) return false;
  return true;
}
