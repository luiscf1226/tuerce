// Bug 4 del PR #82: los ojos de la primera persona no se meten en las cosas. Con un mundo de Rapier de verdad: una
// pared (como la hoja del portón, que es un cuerpo dinámico), un tronco al lado y el suelo.
import { describe, expect, it } from "vitest";
import { crearMundo } from "../motor/fisica";
import { espacioDeLosOjos } from "./despejado";
import { DESPEJE, despejarOjos } from "./ojos";

async function mundoCon(armar: (r: Awaited<ReturnType<typeof crearMundo>>) => void) {
  const m = await crearMundo();
  armar(m);
  m.mundo.step();
  return espacioDeLosOjos(m.rapier, m.mundo);
}

describe("los ojos de la primera persona", () => {
  it("sin nada cerca, van donde querían", async () => {
    const espacio = await mundoCon(() => {});
    const ojos = despejarOjos(espacio, { x: 0, y: 1.2, z: 0 }, { x: 0.17, y: 1.25, z: 0 });
    expect(ojos.x).toBeCloseTo(0.17);
    expect(ojos.y).toBeCloseTo(1.25);
  });

  it("con la cabeza pegada a una pared que se mueve, quedan de este lado y a más de 30 cm", async () => {
    // La pared en x = 0.2 (de 0.2 a 0.3), un cuerpo dinámico como la hoja del portón
    const espacio = await mundoCon(({ rapier, mundo }) => {
      const hoja = mundo.createRigidBody(rapier.RigidBodyDesc.dynamic().setTranslation(0.25, 1.2, 0));
      mundo.createCollider(rapier.ColliderDesc.cuboid(0.05, 1.2, 0.85), hoja);
    });
    const ojos = despejarOjos(espacio, { x: 0, y: 1.2, z: 0 }, { x: 0.17, y: 1.25, z: 0 });
    expect(0.2 - ojos.x).toBeGreaterThanOrEqual(DESPEJE.distancia - 0.01);
    // Sin cruzarla: antes, los ojos quedaban a 3 cm de la cara de la pared y la textura tapaba la vista
    expect(ojos.x).toBeLessThan(0.2);
  });

  it("con un tronco al lado, se corren hacia afuera", async () => {
    const espacio = await mundoCon(({ rapier, mundo }) => {
      mundo.createCollider(rapier.ColliderDesc.cylinder(1.5, 0.34).setTranslation(0, 1.5, 0.5));
    });
    const ojos = despejarOjos(espacio, { x: 0, y: 1.2, z: 0 }, { x: 0.17, y: 1.25, z: 0 });
    const alTronco = Math.hypot(ojos.x, ojos.z - 0.5) - 0.34;
    expect(alTronco).toBeGreaterThanOrEqual(DESPEJE.distancia - 0.01);
  });

  it("tirados en el suelo, suben hasta quedar despegados de él", async () => {
    const espacio = await mundoCon(({ rapier, mundo }) => {
      mundo.createCollider(rapier.ColliderDesc.cuboid(5, 0.12, 5).setTranslation(0, 0.12, 0));
    });
    const ojos = despejarOjos(espacio, { x: 0, y: 0.38, z: 0 }, { x: 0.17, y: 0.43, z: 0 });
    expect(ojos.y - 0.24).toBeGreaterThanOrEqual(DESPEJE.distancia - 0.01);
  });

  it("en un rincón no cruzan ninguna de las dos paredes", async () => {
    const espacio = await mundoCon(({ rapier, mundo }) => {
      mundo.createCollider(rapier.ColliderDesc.cuboid(0.05, 1.5, 2).setTranslation(0.25, 1.5, 0));
      mundo.createCollider(rapier.ColliderDesc.cuboid(2, 1.5, 0.05).setTranslation(0, 1.5, 0.25));
    });
    const ojos = despejarOjos(espacio, { x: 0, y: 1.2, z: 0 }, { x: 0.12, y: 1.25, z: 0.12 });
    expect(ojos.x).toBeLessThan(0.2);
    expect(ojos.z).toBeLessThan(0.2);
    expect(Math.min(0.2 - ojos.x, 0.2 - ojos.z)).toBeGreaterThan(0.2);
  });

  it("no ven a los muñecos: la cabeza propia está en el medio", async () => {
    const espacio = await mundoCon(({ rapier, mundo }) => {
      // Los muñecos van en los grupos de choque 1 y 2 (muneco.ts)
      const grupos = ((0b10 << 16) | 0xffff) >>> 0;
      mundo.createCollider(rapier.ColliderDesc.ball(0.15).setTranslation(0, 1.2, 0).setCollisionGroups(grupos));
    });
    const ojos = despejarOjos(espacio, { x: 0, y: 1.2, z: 0 }, { x: 0.17, y: 1.25, z: 0 });
    expect(ojos.x).toBeCloseTo(0.17);
  });
});
