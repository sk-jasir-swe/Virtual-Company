import * as THREE from 'three';
import type { EffectiveAccessType } from '@vo/shared';
import type { SeatKind } from '@/components/office/roomGeometry';
import { getFabricMaterial, getMaterialBank, type MonitorVariant } from './materials';

/**
 * Adds a soft grounded ambient-occlusion shadow disk beneath any chair or table.
 */
export function createContactShadow(radiusX: number, radiusZ: number): THREE.Mesh {
  const bank = getMaterialBank();
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(radiusX * 2, radiusZ * 2),
    new THREE.MeshBasicMaterial({
      map: bank.contactShadowTexture,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.004;
  return shadow;
}

/**
 * Creates a realistic office chair tailored to `kind` (executive leather, ergonomic mesh,
 * conference chair, visitor armchair, cafe bentwood chair, bar stool, or invisible spot on sofa/bench).
 * Local facing convention: chair faces +Z (backrest is at -Z).
 */
export function createOfficeChair(kind: SeatKind, seatHeight: number): THREE.Group {
  const bank = getMaterialBank();
  const group = new THREE.Group();

  // Sofa & terrace bench seats rely on the sofa/bench furniture mesh itself
  if (kind === 'sofa' || kind === 'bench') {
    return group;
  }

  group.add(createContactShadow(0.36, 0.36));

  if (kind === 'stool') {
    // High modern coworking / espresso bar stool
    const post = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.025, seatHeight - 0.06, 12),
      bank.darkSteel,
    );
    post.position.y = (seatHeight - 0.06) / 2 + 0.02;
    post.castShadow = true;
    group.add(post);

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.022, 20), bank.darkSteel);
    base.position.y = 0.011;
    group.add(base);

    const footRing = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.009, 8, 24), bank.brushedChrome);
    footRing.rotation.x = Math.PI / 2;
    footRing.position.y = 0.22;
    group.add(footRing);

    const seat = new THREE.Mesh(
      new THREE.CylinderGeometry(0.19, 0.18, 0.055, 22),
      bank.walnutWood,
    );
    seat.position.y = seatHeight - 0.02;
    seat.castShadow = true;
    seat.receiveShadow = true;
    group.add(seat);

    const lowBack = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.035), bank.walnutWood);
    lowBack.position.set(0, seatHeight + 0.07, -0.17);
    lowBack.rotation.x = -0.14;
    group.add(lowBack);
    return group;
  }

  if (kind === 'cafe') {
    // Bentwood minimalist cafe dining chair
    const legOffsets: Array<[number, number]> = [
      [-0.17, -0.17],
      [0.17, -0.17],
      [-0.17, 0.17],
      [0.17, 0.17],
    ];
    for (const [lx, lz] of legOffsets) {
      const leg = new THREE.Mesh(
        new THREE.CylinderGeometry(0.014, 0.011, seatHeight - 0.02, 10),
        bank.lightOakWood,
      );
      leg.position.set(lx, (seatHeight - 0.02) / 2, lz);
      leg.castShadow = true;
      group.add(leg);
    }

    const seat = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.21, 0.036, 20),
      bank.lightOakWood,
    );
    seat.position.y = seatHeight - 0.018;
    seat.castShadow = true;
    seat.receiveShadow = true;
    group.add(seat);

    // Curved wooden backrest hoop
    const backArc = new THREE.Mesh(
      new THREE.TorusGeometry(0.205, 0.018, 10, 24, Math.PI * 0.92),
      bank.lightOakWood,
    );
    backArc.rotation.x = Math.PI / 2;
    backArc.rotation.z = Math.PI * 0.54;
    backArc.position.set(0, seatHeight + 0.28, -0.02);
    backArc.castShadow = true;
    group.add(backArc);

    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.013, 0.014, 0.3, 8),
        bank.lightOakWood,
      );
      post.position.set(side * 0.165, seatHeight + 0.14, -0.14);
      post.rotation.x = -0.12;
      group.add(post);
    }
    return group;
  }

  if (kind === 'visitor') {
    // Mid-century modern upholstered visitor / lounge armchair
    const upholstery = getFabricMaterial('#6A6258');
    const legs: Array<[number, number]> = [
      [-0.22, -0.2],
      [0.22, -0.2],
      [-0.22, 0.2],
      [0.22, 0.2],
    ];
    for (const [lx, lz] of legs) {
      const leg = new THREE.Mesh(
        new THREE.CylinderGeometry(0.017, 0.012, seatHeight - 0.05, 10),
        bank.walnutWood,
      );
      leg.position.set(lx, (seatHeight - 0.05) / 2, lz);
      leg.castShadow = true;
      group.add(leg);
    }

    const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.1, 0.5), upholstery);
    cushion.position.set(0, seatHeight - 0.02, 0);
    cushion.castShadow = true;
    cushion.receiveShadow = true;
    group.add(cushion);

    const back = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.42, 0.095), upholstery);
    back.position.set(0, seatHeight + 0.2, -0.21);
    back.rotation.x = -0.14;
    back.castShadow = true;
    group.add(back);

    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.22, 0.46), upholstery);
      arm.position.set(side * 0.24, seatHeight + 0.11, -0.01);
      arm.castShadow = true;
      group.add(arm);
    }
    return group;
  }

  // Ergonomic Mesh Office Chair (desk / conference) & Executive High-Back Leather Chair
  const isExec = kind === 'executive';
  const baseMat = isExec ? bank.brushedChrome : bank.darkSteel;
  const seatMat = isExec ? bank.leatherCognac : bank.chairMeshFabric;
  const backMat = isExec ? bank.leatherCognac : bank.chairMeshFabric;

  // 5-star caster wheelbase
  for (let i = 0; i < 5; i += 1) {
    const angle = (i / 5) * Math.PI * 2;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.022, 0.29), baseMat);
    arm.position.set(Math.sin(angle) * 0.145, 0.055, Math.cos(angle) * 0.145);
    arm.rotation.y = angle;
    arm.castShadow = true;
    group.add(arm);

    const caster = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.022, 10), bank.darkSteel);
    caster.rotation.z = Math.PI / 2;
    caster.position.set(Math.sin(angle) * 0.275, 0.024, Math.cos(angle) * 0.275);
    group.add(caster);
  }

  // Pneumatic chrome gas lift cylinder
  const stem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.026, 0.03, seatHeight - 0.08, 12),
    bank.brushedChrome,
  );
  stem.position.y = (seatHeight - 0.08) / 2 + 0.05;
  group.add(stem);

  // Sculpted Seat Pan Cushion
  const seatPan = new THREE.Mesh(
    new THREE.BoxGeometry(isExec ? 0.54 : 0.48, 0.072, isExec ? 0.5 : 0.46),
    seatMat,
  );
  seatPan.position.set(0, seatHeight - 0.01, 0.01);
  seatPan.castShadow = true;
  seatPan.receiveShadow = true;
  group.add(seatPan);

  // Backrest Spine + Contoured Backrest
  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.34, 0.032), bank.darkSteel);
  spine.position.set(0, seatHeight + 0.14, -0.23);
  spine.rotation.x = -0.14;
  group.add(spine);

  const backH = isExec ? 0.68 : 0.52;
  const backW = isExec ? 0.52 : 0.46;
  const backrest = new THREE.Mesh(new THREE.BoxGeometry(backW, backH, 0.055), backMat);
  backrest.position.set(0, seatHeight + backH * 0.5 + 0.04, -0.22);
  backrest.rotation.x = -0.11;
  backrest.castShadow = true;
  group.add(backrest);

  // Executive headrest cushion
  if (isExec) {
    const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.07), seatMat);
    headrest.position.set(0, seatHeight + backH + 0.07, -0.25);
    headrest.castShadow = true;
    group.add(headrest);
  } else {
    // Ergonomic horizontal lumbar bar
    const lumbar = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.05, 0.025), bank.darkSteel);
    lumbar.position.set(0, seatHeight + 0.21, -0.25);
    group.add(lumbar);
  }

  // Ergonomic T-Armrests
  for (const side of [-1, 1]) {
    const armX = side * (isExec ? 0.28 : 0.255);
    const support = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.21, 0.032), baseMat);
    support.position.set(armX, seatHeight + 0.1, -0.02);
    group.add(support);

    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.026, 0.28), bank.leatherDark);
    pad.position.set(armX, seatHeight + 0.21, 0.02);
    pad.castShadow = true;
    group.add(pad);
  }

  return group;
}

/**
 * Realistic modern open laptop (aluminum body, dark keyboard, glowing display).
 * Local facing: screen faces +Z (toward the seated employee!).
 */
function createLaptop(screenMat: THREE.Material): THREE.Group {
  const bank = getMaterialBank();
  const laptop = new THREE.Group();

  const base = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.012, 0.22), bank.brushedChrome);
  base.position.y = 0.006;
  base.castShadow = true;
  laptop.add(base);

  const kb = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.004, 0.11), bank.darkSteel);
  kb.position.set(0, 0.013, -0.02);
  laptop.add(kb);

  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, 0.012, -0.105);
  lidPivot.rotation.x = -0.24;
  laptop.add(lidPivot);

  const lidBack = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.21, 0.008), bank.brushedChrome);
  lidBack.position.set(0, 0.105, 0);
  lidBack.castShadow = true;
  lidPivot.add(lidBack);

  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.308, 0.188), screenMat);
  screen.position.set(0, 0.105, 0.005);
  lidPivot.add(screen);

  return laptop;
}

/**
 * Realistic slim modern 27" monitor on brushed steel stand.
 * Local facing: screen faces +Z (toward the seated employee).
 */
function createMonitor(screenMat: THREE.Material, wide = false): THREE.Group {
  const bank = getMaterialBank();
  const mon = new THREE.Group();
  const w = wide ? 0.72 : 0.56;
  const h = 0.34;

  const base = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.012, 0.16), bank.darkSteel);
  base.position.y = 0.006;
  mon.add(base);

  const stand = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.22, 0.028), bank.darkSteel);
  stand.position.set(0, 0.11, -0.04);
  mon.add(stand);

  const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, h + 0.02, 0.02), bank.darkSteel);
  frame.position.set(0, 0.28, -0.01);
  frame.castShadow = true;
  mon.add(frame);

  const display = new THREE.Mesh(new THREE.PlaneGeometry(w, h), screenMat);
  display.position.set(0, 0.28, 0.002);
  mon.add(display);

  return mon;
}

function createCoffeeMug(color = '#F4F1EC'): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.25 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.033, 0.088, 14), mat);
  body.position.y = 0.044;
  body.castShadow = true;
  g.add(body);

  const coffee = new THREE.Mesh(
    new THREE.CircleGeometry(0.031, 12),
    new THREE.MeshStandardMaterial({ color: '#3B2314', roughness: 0.2 }),
  );
  coffee.rotation.x = -Math.PI / 2;
  coffee.position.y = 0.082;
  g.add(coffee);

  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.006, 6, 12, Math.PI), mat);
  handle.rotation.z = -Math.PI / 2;
  handle.position.set(0.036, 0.046, 0);
  g.add(handle);
  return g;
}

function createDeskLamp(): THREE.Group {
  const bank = getMaterialBank();
  const g = new THREE.Group();

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.075, 0.018, 16), bank.darkSteel);
  base.position.y = 0.009;
  g.add(base);

  const arm1 = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.01, 0.24, 8), bank.brassAccent);
  arm1.position.set(0, 0.12, -0.02);
  arm1.rotation.x = -0.2;
  g.add(arm1);

  const arm2 = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.009, 0.2, 8), bank.brassAccent);
  arm2.position.set(0, 0.28, 0.03);
  arm2.rotation.x = 0.72;
  g.add(arm2);

  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.095, 16, 1, true), bank.darkSteel);
  shade.position.set(0, 0.33, 0.11);
  shade.rotation.x = 0.28;
  g.add(shade);

  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.022, 10, 8),
    new THREE.MeshBasicMaterial({ color: '#FFF3D1' }),
  );
  bulb.position.set(0, 0.31, 0.11);
  g.add(bulb);

  return g;
}

/**
 * Modern ergonomic workstation desk with glowing monitor(s), open laptop, mouse, mug, and acoustic divider.
 * Local facing: employee sits on the +Z side looking toward -Z (monitors face +Z).
 */
export function createWorkstationDesk(params: {
  width: number;
  depth: number;
  monitorVariant: MonitorVariant;
  dualMonitor?: boolean;
  hasLamp?: boolean;
}): THREE.Group {
  const bank = getMaterialBank();
  const g = new THREE.Group();
  const deskH = 0.74;
  const { width, depth, monitorVariant, dualMonitor = false, hasLamp = false } = params;

  g.add(createContactShadow(width * 0.56, depth * 0.62));

  // Solid light-oak desktop slab
  const top = new THREE.Mesh(new THREE.BoxGeometry(width, 0.036, depth), bank.lightOakWood);
  top.position.y = deskH - 0.018;
  top.castShadow = true;
  top.receiveShadow = true;
  g.add(top);

  // Matte steel architectural side legs
  for (const side of [-1, 1]) {
    const legX = side * (width / 2 - 0.06);
    for (const zOff of [-depth / 2 + 0.08, depth / 2 - 0.08]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.038, deskH - 0.036, 0.038), bank.darkSteel);
      leg.position.set(legX, (deskH - 0.036) / 2, zOff);
      leg.castShadow = true;
      g.add(leg);
    }
    const footBar = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.024, depth - 0.12), bank.darkSteel);
    footBar.position.set(legX, 0.012, 0);
    g.add(footBar);
  }

  // Acoustic felt privacy back-screen along -Z edge
  const divider = new THREE.Mesh(
    new THREE.BoxGeometry(width - 0.06, 0.34, 0.024),
    getFabricMaterial('#8D877D'),
  );
  divider.position.set(0, deskH + 0.16, -depth / 2 + 0.02);
  divider.castShadow = true;
  g.add(divider);

  const screenMat = bank.monitorMaterials[monitorVariant];

  // Monitors + Open Laptop
  if (dualMonitor) {
    const m1 = createMonitor(screenMat, false);
    m1.position.set(-0.28, deskH, -0.14);
    m1.rotation.y = 0.14;
    g.add(m1);

    const m2 = createMonitor(bank.monitorMaterials.marketing, false);
    m2.position.set(0.3, deskH, -0.14);
    m2.rotation.y = -0.16;
    g.add(m2);
  } else {
    const mon = createMonitor(screenMat, true);
    mon.position.set(-0.08, deskH, -0.16);
    g.add(mon);
  }

  const laptop = createLaptop(screenMat);
  laptop.position.set(0.04, deskH, 0.12);
  g.add(laptop);

  // Desk mat + wireless mouse + mug + notebook
  const matMesh = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.004, 0.32), bank.leatherDark);
  matMesh.position.set(0.05, deskH + 0.002, 0.14);
  g.add(matMesh);

  const mouse = new THREE.Mesh(new THREE.CapsuleGeometry(0.02, 0.04, 6, 8), bank.darkSteel);
  mouse.rotation.x = Math.PI / 2;
  mouse.position.set(0.32, deskH + 0.015, 0.16);
  g.add(mouse);

  const mug = createCoffeeMug('#F5EFE6');
  mug.position.set(-0.48, deskH, 0.12);
  g.add(mug);

  if (hasLamp) {
    const lamp = createDeskLamp();
    lamp.position.set(width / 2 - 0.18, deskH, -0.16);
    lamp.rotation.y = -0.6;
    g.add(lamp);
  }

  return g;
}

/**
 * Grand Walnut Executive Desk for CEO / CTO / HR Private Cabins.
 * Executive sits on -Z side facing +Z; visitors sit on +Z side facing -Z.
 */
export function createExecutiveDesk(): THREE.Group {
  const bank = getMaterialBank();
  const g = new THREE.Group();
  const w = 2.05;
  const d = 0.96;
  const h = 0.76;

  g.add(createContactShadow(w * 0.56, d * 0.62));

  // Thick beveled walnut tabletop
  const top = new THREE.Mesh(new THREE.BoxGeometry(w, 0.055, d), bank.walnutWood);
  top.position.y = h - 0.0275;
  top.castShadow = true;
  top.receiveShadow = true;
  g.add(top);

  // Drawer pedestals left & right + front walnut modesty panel
  for (const side of [-1, 1]) {
    const ped = new THREE.Mesh(new THREE.BoxGeometry(0.46, h - 0.06, d - 0.12), bank.walnutWood);
    ped.position.set(side * (w / 2 - 0.25), (h - 0.06) / 2, 0);
    ped.castShadow = true;
    ped.receiveShadow = true;
    g.add(ped);

    // Brass drawer pulls
    for (let dr = 0; dr < 3; dr += 1) {
      const pull = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.012, 0.018), bank.brassAccent);
      pull.position.set(side * (w / 2 - 0.25), 0.18 + dr * 0.21, -d / 2 + 0.05);
      g.add(pull);
    }
  }

  const modesty = new THREE.Mesh(new THREE.BoxGeometry(w - 0.94, h - 0.16, 0.04), bank.walnutWood);
  modesty.position.set(0, (h - 0.16) / 2 + 0.08, d / 2 - 0.12);
  modesty.castShadow = true;
  g.add(modesty);

  // Executive leather desk blotter
  const blotter = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.006, 0.44), bank.leatherDark);
  blotter.position.set(0, h + 0.003, -0.14);
  g.add(blotter);

  // Laptop + Ultrawide Monitor facing the executive (-Z!)
  const mon = createMonitor(bank.monitorMaterials.executive, true);
  mon.position.set(0.28, h, 0.14);
  mon.rotation.y = Math.PI - 0.18;
  g.add(mon);

  const laptop = createLaptop(bank.monitorMaterials.executive);
  laptop.position.set(-0.18, h, -0.12);
  laptop.rotation.y = Math.PI;
  g.add(laptop);

  // Brass banker/architect lamp + coffee mug + brass desk nameplate
  const lamp = createDeskLamp();
  lamp.position.set(-0.76, h, 0.12);
  lamp.rotation.y = Math.PI + 0.5;
  g.add(lamp);

  const mug = createCoffeeMug('#E9DFD2');
  mug.position.set(0.68, h, -0.18);
  g.add(mug);

  const plaque = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.042, 0.04), bank.brassAccent);
  plaque.position.set(0.32, h + 0.021, 0.34);
  g.add(plaque);

  return g;
}

/**
 * Sculpted walnut boardroom / conference table with recessed cable strip, speakerphone puck,
 * and glass water carafe.
 */
export function createConferenceTable(length: number, width: number): THREE.Group {
  const bank = getMaterialBank();
  const g = new THREE.Group();
  const h = 0.75;

  g.add(createContactShadow(length * 0.55, width * 0.58));

  const top = new THREE.Mesh(new THREE.BoxGeometry(length, 0.052, width), bank.walnutWood);
  top.position.y = h - 0.026;
  top.castShadow = true;
  top.receiveShadow = true;
  g.add(top);

  // Sculpted architectural steel pedestal bases
  const legCount = length > 4.2 ? 3 : 2;
  for (let i = 0; i < legCount; i += 1) {
    const lx =
      legCount === 2
        ? (i === 0 ? -1 : 1) * (length * 0.32)
        : (i - 1) * (length * 0.36);

    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.11, h - 0.08, 16),
      bank.darkSteel,
    );
    pillar.position.set(lx, (h - 0.08) / 2 + 0.03, 0);
    pillar.castShadow = true;
    g.add(pillar);

    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.028, width * 0.62), bank.darkSteel);
    foot.position.set(lx, 0.014, 0);
    g.add(foot);
  }

  // Center brushed-aluminum power/data cable tray
  const tray = new THREE.Mesh(
    new THREE.BoxGeometry(Math.max(0.8, length * 0.55), 0.008, 0.18),
    bank.brushedChrome,
  );
  tray.position.set(0, h + 0.004, 0);
  g.add(tray);

  // Conference room audio speakerphone puck
  const puck = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.125, 0.032, 20), bank.darkSteel);
  puck.position.set(0, h + 0.018, 0);
  g.add(puck);

  const ledRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.078, 0.005, 8, 24),
    new THREE.MeshBasicMaterial({ color: '#58C48B' }),
  );
  ledRing.rotation.x = Math.PI / 2;
  ledRing.position.set(0, h + 0.036, 0);
  g.add(ledRing);

  // Water carafe & mugs along center
  if (length >= 2.6) {
    const carafe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.052, 0.21, 14),
      bank.glassPartition,
    );
    carafe.position.set(-length * 0.22, h + 0.105, 0.12);
    g.add(carafe);

    const mug = createCoffeeMug('#F5EFE6');
    mug.position.set(length * 0.24, h, -0.18);
    g.add(mug);
  }

  return g;
}

export function createCafeTable(radius: number, outdoor = false): THREE.Group {
  const bank = getMaterialBank();
  const g = new THREE.Group();
  const h = 0.74;

  g.add(createContactShadow(radius * 1.15, radius * 1.15));

  const topMat = outdoor ? bank.terraceDeck : bank.lightOakWood;
  const top = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.036, 28), topMat);
  top.position.y = h - 0.018;
  top.castShadow = true;
  top.receiveShadow = true;
  g.add(top);

  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, h - 0.04, 12), bank.darkSteel);
  post.position.y = (h - 0.04) / 2;
  post.castShadow = true;
  g.add(post);

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.025, 20), bank.darkSteel);
  base.position.y = 0.0125;
  g.add(base);

  // Warm ceramic cups on the cafe table
  const mug1 = createCoffeeMug('#FAF7F2');
  mug1.position.set(-0.14, h, 0.08);
  g.add(mug1);

  const mug2 = createCoffeeMug('#D7C2A8');
  mug2.position.set(0.16, h, -0.09);
  g.add(mug2);

  return g;
}

export function createCoffeeTable(width: number, depth: number): THREE.Group {
  const bank = getMaterialBank();
  const g = new THREE.Group();
  const h = 0.42;

  g.add(createContactShadow(width * 0.56, depth * 0.58));

  const top = new THREE.Mesh(new THREE.BoxGeometry(width, 0.038, depth), bank.lightOakWood);
  top.position.y = h - 0.019;
  top.castShadow = true;
  top.receiveShadow = true;
  g.add(top);

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.012, h - 0.038, 10), bank.darkSteel);
      leg.position.set(sx * (width / 2 - 0.08), (h - 0.038) / 2, sz * (depth / 2 - 0.08));
      g.add(leg);
    }
  }

  // Stack of art books & ceramic mug
  const book = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.026, 0.3),
    getFabricMaterial('#2B5B84'),
  );
  book.position.set(-0.18, h + 0.013, 0.04);
  book.rotation.y = 0.22;
  g.add(book);

  const mug = createCoffeeMug('#F5F1EB');
  mug.position.set(0.24, h, -0.06);
  g.add(mug);

  return g;
}

export function createSofaModule(width: number): THREE.Group {
  const bank = getMaterialBank();
  const g = new THREE.Group();
  const seatH = 0.42;

  g.add(createContactShadow(width * 0.54, 0.52));

  // Solid oak base plinth
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(width, 0.14, 0.84), bank.lightOakWood);
  plinth.position.set(0, 0.14, 0);
  plinth.castShadow = true;
  g.add(plinth);

  // Plush seat cushions
  const cushionCount = Math.max(2, Math.round(width / 0.8));
  const cw = (width - 0.14) / cushionCount;
  for (let i = 0; i < cushionCount; i += 1) {
    const cx = -(width - 0.14) / 2 + cw / 2 + i * cw;
    const cushion = new THREE.Mesh(new THREE.BoxGeometry(cw - 0.02, 0.18, 0.72), bank.sofaFabric);
    cushion.position.set(cx, seatH - 0.07, 0.04);
    cushion.castShadow = true;
    cushion.receiveShadow = true;
    g.add(cushion);
  }

  // Backrest & Side Arms
  const back = new THREE.Mesh(new THREE.BoxGeometry(width, 0.52, 0.18), bank.sofaFabric);
  back.position.set(0, seatH + 0.16, -0.34);
  back.castShadow = true;
  g.add(back);

  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.34, 0.86), bank.sofaFabric);
    arm.position.set(side * (width / 2 - 0.07), seatH + 0.08, 0);
    arm.castShadow = true;
    g.add(arm);
  }

  // Warm terracotta accent throw pillows
  const pillowMat = getFabricMaterial('#9C5D43');
  for (const side of [-1, 1]) {
    const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.1), pillowMat);
    pillow.position.set(side * (width / 2 - 0.28), seatH + 0.16, -0.18);
    pillow.rotation.set(-0.24, side * -0.35, 0);
    pillow.castShadow = true;
    g.add(pillow);
  }

  return g;
}

export function createBarCounter(length: number, depth: number, isEspresso = false): THREE.Group {
  const bank = getMaterialBank();
  const g = new THREE.Group();
  const h = 1.02;

  g.add(createContactShadow(length * 0.54, depth * 0.6));

  const body = new THREE.Mesh(
    new THREE.BoxGeometry(length - 0.08, h - 0.05, depth - 0.14),
    isEspresso ? bank.slatWall : bank.walnutWood,
  );
  body.position.y = (h - 0.05) / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  const counterTop = new THREE.Mesh(
    new THREE.BoxGeometry(length, 0.055, depth),
    isEspresso ? bank.ceramicWhite : bank.lightOakWood,
  );
  counterTop.position.y = h - 0.0275;
  counterTop.castShadow = true;
  counterTop.receiveShadow = true;
  g.add(counterTop);

  if (isEspresso) {
    // Dual-group stainless steel espresso machine
    const machine = new THREE.Mesh(
      new THREE.BoxGeometry(0.72, 0.42, 0.42),
      bank.brushedChrome,
    );
    machine.position.set(-length * 0.24, h + 0.21, -0.04);
    machine.castShadow = true;
    g.add(machine);

    const machineAccent = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.1, 0.44), bank.darkSteel);
    machineAccent.position.set(-length * 0.24, h + 0.34, -0.04);
    g.add(machineAccent);

    // Glass pastry dome & stacked ceramic cups
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
      bank.glassPartition,
    );
    dome.position.set(length * 0.22, h + 0.01, 0);
    g.add(dome);

    for (let i = 0; i < 3; i += 1) {
      const mug = createCoffeeMug('#FAF6F0');
      mug.position.set(0.08 + i * 0.12, h, -0.05);
      g.add(mug);
    }
  }

  return g;
}

export function createCredenza(width: number): THREE.Group {
  const bank = getMaterialBank();
  const g = new THREE.Group();
  const h = 0.72;

  const cab = new THREE.Mesh(new THREE.BoxGeometry(width, h - 0.12, 0.44), bank.walnutWood);
  cab.position.y = (h - 0.12) / 2 + 0.12;
  cab.castShadow = true;
  cab.receiveShadow = true;
  g.add(cab);

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.012, 0.12, 8), bank.brassAccent);
      leg.position.set(sx * (width / 2 - 0.12), 0.06, sz * 0.16);
      g.add(leg);
    }
  }

  // Decor books & small sculpture on top
  const bookColors = ['#2B5B84', '#8C6239', '#3D4C5C', '#6D547E'];
  bookColors.forEach((c, idx) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.24, 0.18), getFabricMaterial(c));
    b.position.set(-width * 0.28 + idx * 0.045, h + 0.12, 0);
    g.add(b);
  });

  return g;
}

export function createPresentationWall(width: number): THREE.Group {
  const bank = getMaterialBank();
  const g = new THREE.Group();

  // Warm oak acoustic wood slat panel
  const slatPanel = new THREE.Mesh(new THREE.BoxGeometry(width, 2.55, 0.06), bank.slatWall);
  slatPanel.position.set(0, 1.35, 0);
  slatPanel.receiveShadow = true;
  g.add(slatPanel);

  // Wall-mounted 75" ultrathin presentation display
  const tvW = Math.min(2.2, width * 0.72);
  const tvH = tvW * 0.56;
  const bezel = new THREE.Mesh(new THREE.BoxGeometry(tvW + 0.06, tvH + 0.06, 0.045), bank.darkSteel);
  bezel.position.set(0, 1.56, 0.055);
  bezel.castShadow = true;
  g.add(bezel);

  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(tvW, tvH),
    bank.monitorMaterials.conference,
  );
  screen.position.set(0, 1.56, 0.08);
  g.add(screen);

  return g;
}

export function createWhiteboard(width: number): THREE.Group {
  const bank = getMaterialBank();
  const g = new THREE.Group();

  const frame = new THREE.Mesh(new THREE.BoxGeometry(width + 0.06, 1.24, 0.032), bank.brushedChrome);
  frame.position.y = 1.54;
  g.add(frame);

  const board = new THREE.Mesh(new THREE.BoxGeometry(width, 1.18, 0.038), bank.ceramicWhite);
  board.position.y = 1.54;
  g.add(board);

  // Subtle marker tray
  const tray = new THREE.Mesh(new THREE.BoxGeometry(width * 0.6, 0.025, 0.08), bank.brushedChrome);
  tray.position.set(0, 0.94, 0.045);
  g.add(tray);

  return g;
}

export function createTerraceBench(length: number): THREE.Group {
  const bank = getMaterialBank();
  const g = new THREE.Group();
  const h = 0.44;

  g.add(createContactShadow(length * 0.54, 0.34));

  const slatCount = 4;
  for (let i = 0; i < slatCount; i += 1) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(length, 0.036, 0.095), bank.terraceDeck);
    slat.position.set(0, h - 0.018, -0.16 + i * 0.11);
    slat.castShadow = true;
    slat.receiveShadow = true;
    g.add(slat);
  }

  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, h - 0.04, 0.42), bank.darkSteel);
    leg.position.set(side * (length / 2 - 0.18), (h - 0.04) / 2, 0);
    leg.castShadow = true;
    g.add(leg);
  }

  return g;
}

/**
 * Lush architectural potted indoor plant (ceramic planter + multi-stem organic foliage).
 */
export function createPottedPlant(scale = 1): THREE.Group {
  const bank = getMaterialBank();
  const g = new THREE.Group();

  g.add(createContactShadow(0.28 * scale, 0.28 * scale));

  // Modern matte ceramic planter
  const pot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.21, 0.165, 0.38, 18),
    bank.ceramicWhite,
  );
  pot.position.y = 0.19;
  pot.castShadow = true;
  pot.receiveShadow = true;
  g.add(pot);

  const soil = new THREE.Mesh(
    new THREE.CylinderGeometry(0.195, 0.195, 0.02, 16),
    new THREE.MeshStandardMaterial({ color: '#3E2E22', roughness: 0.96 }),
  );
  soil.position.y = 0.37;
  g.add(soil);

  // Branching woody stems + lush broad curved tropical leaves (fiddle-leaf fig style)
  const stem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.016, 0.024, 0.85, 8),
    new THREE.MeshStandardMaterial({ color: '#5A4330', roughness: 0.9 }),
  );
  stem.position.y = 0.72;
  stem.castShadow = true;
  g.add(stem);

  const leafGeo = new THREE.SphereGeometry(0.16, 10, 8);
  leafGeo.scale(0.85, 0.12, 1.45);

  for (let i = 0; i < 14; i += 1) {
    const angle = i * 2.39996; // golden angle phyllotaxis!
    const y = 0.56 + (i / 14) * 0.68;
    const radius = 0.13 + (1 - i / 16) * 0.14;
    const leaf = new THREE.Mesh(leafGeo, i % 2 === 0 ? bank.foliageDark : bank.foliageLight);
    leaf.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
    leaf.rotation.set(0.32 + (i % 3) * 0.12, -angle + Math.PI / 2, 0);
    leaf.castShadow = true;
    g.add(leaf);
  }

  g.scale.setScalar(scale);
  return g;
}

/**
 * Architectural Glass/Walnut Doorway Hardware for Corridor Thresholds.
 */
export function createOfficeDoor(params: {
  access: EffectiveAccessType;
  width?: number;
  height?: number;
  isCabin?: boolean;
}): THREE.Group {
  const bank = getMaterialBank();
  const g = new THREE.Group();
  const w = params.width ?? 1.1;
  const h = params.height ?? 2.35;

  // Anodized dark aluminum doorframe
  for (const side of [-1, 1]) {
    const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.06, h, 0.14), bank.darkSteel);
    jamb.position.set(side * (w / 2 + 0.03), h / 2, 0);
    g.add(jamb);
  }
  const header = new THREE.Mesh(new THREE.BoxGeometry(w + 0.12, 0.07, 0.14), bank.darkSteel);
  header.position.set(0, h + 0.035, 0);
  g.add(header);

  // Door leaf (open slightly if DIRECT_ENTRY / TEMP_GRANTED, closed walnut/glass if KNOCK_REQUIRED / RESTRICTED)
  const isOpen = params.access === 'DIRECT_ENTRY' || params.access === 'TEMP_GRANTED';
  const pivot = new THREE.Group();
  pivot.position.set(-w / 2, 0, 0);
  pivot.rotation.y = isOpen ? -0.78 : 0; // welcoming open angle when direct entry!
  g.add(pivot);

  const leafMat =
    params.access === 'RESTRICTED'
      ? getFabricMaterial('#5E332E')
      : params.isCabin
        ? bank.walnutWood
        : bank.glassPartition;

  const leaf = new THREE.Mesh(new THREE.BoxGeometry(w - 0.02, h - 0.02, 0.045), leafMat);
  leaf.position.set(w / 2, h / 2, 0);
  leaf.castShadow = true;
  pivot.add(leaf);

  // Stainless steel pull handle
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.34, 10), bank.brushedChrome);
  handle.position.set(w - 0.12, 1.05, 0.048);
  pivot.add(handle);

  // Subtle status indicator light strip above doorframe
  const indicatorColor =
    params.access === 'RESTRICTED'
      ? '#C8524A'
      : params.access === 'KNOCK_REQUIRED'
        ? '#D9912E'
        : '#49B57A';
  const strip = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.024, 0.03),
    new THREE.MeshBasicMaterial({ color: indicatorColor }),
  );
  strip.position.set(0, h + 0.09, 0.06);
  g.add(strip);

  return g;
}
