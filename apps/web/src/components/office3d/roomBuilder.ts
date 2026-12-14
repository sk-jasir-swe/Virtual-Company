import * as THREE from 'three';
import {
  createBarCounter,
  createCafeTable,
  createCoffeeTable,
  createConferenceTable,
  createCredenza,
  createExecutiveDesk,
  createOfficeChair,
  createOfficeDoor,
  createPottedPlant,
  createPresentationWall,
  createSofaModule,
  createTerraceBench,
  createWhiteboard,
  createWorkstationDesk,
} from './furnitureBuilder';
import type { FurnitureItem3D, Room3DPlan, Seat3D } from './layout3d';
import { getFloorMaterialForRoom, getMaterialBank } from './materials';

export interface SeatVisualHandle {
  seat: Seat3D;
  haloMesh: THREE.Mesh;
  hitMesh: THREE.Mesh;
  worldPosition: THREE.Vector3;
}

export interface BuiltRoom3D {
  group: THREE.Group;
  plan: Room3DPlan;
  seatHandles: SeatVisualHandle[];
  roomHitMesh: THREE.Mesh;
  activeBorderMesh: THREE.Mesh;
  doorLocalPos: THREE.Vector3;
}

function buildFurnitureItem(item: FurnitureItem3D): THREE.Object3D {
  let obj: THREE.Object3D;

  switch (item.kind) {
    case 'work-desk':
      obj = createWorkstationDesk({
        width: item.width,
        depth: item.depth,
        monitorVariant: item.monitorVariant,
        dualMonitor: item.dualMonitor,
        hasLamp: item.hasLamp,
      });
      obj.rotation.y = item.rotationY;
      break;
    case 'executive-desk':
      obj = createExecutiveDesk();
      obj.rotation.y = item.rotationY;
      break;
    case 'conference-table':
      obj = createConferenceTable(item.length, item.width);
      if (item.rotationY) {
        obj.rotation.y = item.rotationY;
      }
      break;
    case 'cafe-table':
      obj = createCafeTable(item.radius, item.outdoor);
      break;
    case 'coffee-table':
      obj = createCoffeeTable(item.width, item.depth);
      break;
    case 'sofa-module':
      obj = createSofaModule(item.width);
      obj.rotation.y = item.rotationY;
      break;
    case 'bar-counter':
      obj = createBarCounter(item.length, item.depth, item.isEspresso);
      obj.rotation.y = item.rotationY;
      break;
    case 'credenza':
      obj = createCredenza(item.width);
      obj.rotation.y = item.rotationY;
      break;
    case 'presentation-wall':
      obj = createPresentationWall(item.width);
      obj.rotation.y = item.rotationY;
      break;
    case 'whiteboard':
      obj = createWhiteboard(item.width);
      obj.rotation.y = item.rotationY;
      break;
    case 'plant':
      obj = createPottedPlant(item.scale);
      break;
    case 'terrace-bench':
      obj = createTerraceBench(item.length);
      obj.rotation.y = item.rotationY;
      break;
    case 'rug': {
      const rug = new THREE.Mesh(
        new THREE.BoxGeometry(item.width, 0.012, item.depth),
        new THREE.MeshStandardMaterial({
          color: item.color,
          roughness: 0.96,
          metalness: 0.0,
        }),
      );
      rug.position.y = 0.006;
      rug.receiveShadow = true;
      obj = rug;
      break;
    }
  }

  obj.position.x = item.x;
  obj.position.z = item.z;
  return obj;
}

/**
 * Builds a complete architectural 3D room from a `Room3DPlan`.
 * Supports two presentation modes:
 * - 'interior': Full-height walls, daylight windows, architectural glass corridor partition, pendant lights, and city backdrop.
 * - 'floorplan': Cutaway dollhouse walls (1.4m glass/plaster) so the entire company building is clear and clickable from above.
 */
export function buildRoom3D(
  plan: Room3DPlan,
  mode: 'interior' | 'floorplan',
  options?: {
    isCurrentRoom?: boolean;
    isHighlighted?: boolean;
  },
): BuiltRoom3D {
  const bank = getMaterialBank();
  const group = new THREE.Group();
  const { width, depth, height, room, doorEdge, isOutdoor } = plan;
  const isInterior = mode === 'interior';
  const wallH = isInterior ? height : 1.38;
  const wallT = 0.14;

  // =========================================================================
  // 1. ARCHITECTURAL FLOOR SLAB & ROOM CLICK TARGET
  // =========================================================================
  const floorMat = getFloorMaterialForRoom(room.type).clone();
  if (floorMat.map) {
    floorMat.map = floorMat.map.clone();
    floorMat.map.repeat.set(Math.max(1, width / 2.2), Math.max(1, depth / 2.2));
    floorMat.map.needsUpdate = true;
  }

  const floorSlab = new THREE.Mesh(new THREE.BoxGeometry(width, 0.1, depth), floorMat);
  floorSlab.position.y = -0.05;
  floorSlab.receiveShadow = true;
  floorSlab.userData = { hitType: 'room', roomId: room.id };
  group.add(floorSlab);

  // Subtle highlight / current-room floor perimeter ribbon
  const activeBorderMat = new THREE.MeshBasicMaterial({
    color: options?.isCurrentRoom ? '#2F8F5B' : '#3B82F6',
    transparent: true,
    opacity: options?.isCurrentRoom ? 0.85 : options?.isHighlighted ? 0.7 : 0,
  });
  // Build a crisp rectangular glowing floor perimeter frame
  const perimeterGroup = new THREE.Group();
  const barThickness = 0.09;
  const makeEdge = (bw: number, bd: number, bx: number, bz: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(bw, bd), activeBorderMat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(bx, 0.018, bz);
    return m;
  };
  perimeterGroup.add(
    makeEdge(width - 0.14, barThickness, 0, -depth / 2 + 0.12),
    makeEdge(width - 0.14, barThickness, 0, depth / 2 - 0.12),
    makeEdge(barThickness, depth - 0.14, -width / 2 + 0.12, 0),
    makeEdge(barThickness, depth - 0.14, width / 2 - 0.12, 0),
  );
  group.add(perimeterGroup);
  // Keep reference to one mesh whose shared material controls perimeter opacity
  const borderProxy = perimeterGroup.children[0] as THREE.Mesh;

  // =========================================================================
  // 2. ARCHITECTURAL WALLS, GLASS PARTITIONS, WINDOWS & DOORS
  // =========================================================================
  const access = room.effectiveAccess ?? room.defaultAccess;
  const doorZ = doorEdge === 'north' ? -depth / 2 : depth / 2;
  const doorLocalPos = new THREE.Vector3(0, 0, doorZ);

  if (isOutdoor) {
    // VERANDA / OPEN-AIR TERRACE: Low glass safety balustrade + timber handrails
    const railH = 1.08;
    const addGlassBalustrade = (len: number, x: number, z: number, rotY: number) => {
      const rail = new THREE.Group();
      rail.position.set(x, 0, z);
      rail.rotation.y = rotY;

      const glass = new THREE.Mesh(
        new THREE.BoxGeometry(len, railH - 0.1, 0.03),
        bank.glassPartition,
      );
      glass.position.y = railH / 2;
      rail.add(glass);

      const handrail = new THREE.Mesh(
        new THREE.BoxGeometry(len + 0.06, 0.05, 0.08),
        bank.terraceDeck,
      );
      handrail.position.y = railH;
      handrail.castShadow = true;
      rail.add(handrail);

      const postCount = Math.max(2, Math.ceil(len / 2.2) + 1);
      for (let i = 0; i < postCount; i += 1) {
        const px = -len / 2 + (i / (postCount - 1)) * len;
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.045, railH, 0.05), bank.darkSteel);
        post.position.set(px, railH / 2, 0);
        rail.add(post);
      }
      group.add(rail);
    };

    // Open south/west/east terrace railing + north sliding glass entry wall
    addGlassBalustrade(width, 0, depth / 2, 0);
    addGlassBalustrade(depth, -width / 2, 0, Math.PI / 2);
    addGlassBalustrade(depth, width / 2, 0, Math.PI / 2);

    // North sliding glass doors back into the office
    const sideGlassW = Math.max(0.5, (width - 1.5) / 2);
    for (const side of [-1, 1]) {
      const panel = new THREE.Mesh(
        new THREE.BoxGeometry(sideGlassW, wallH, 0.06),
        bank.glassPartition,
      );
      panel.position.set(side * (width / 2 - sideGlassW / 2), wallH / 2, -depth / 2);
      group.add(panel);
    }
    const door = createOfficeDoor({ access, width: 1.4, height: Math.min(2.35, wallH) });
    door.position.set(0, 0, -depth / 2);
    group.add(door);
  } else {
    // INDOOR ROOM WALLS
    const solidWallMat = room.type === 'CABIN' ? bank.warmAccentWall : bank.plasterWall;

    // Helper: solid plaster wall with baseboard
    const addSolidWall = (len: number, h: number, x: number, z: number, rotY: number) => {
      const wg = new THREE.Group();
      wg.position.set(x, 0, z);
      wg.rotation.y = rotY;

      const wall = new THREE.Mesh(new THREE.BoxGeometry(len, h, wallT), solidWallMat);
      wall.position.y = h / 2;
      wall.castShadow = isInterior;
      wall.receiveShadow = true;
      wg.add(wall);

      // Subtle architectural oak/dark baseboard
      const base = new THREE.Mesh(new THREE.BoxGeometry(len, 0.1, wallT + 0.02), bank.darkSteel);
      base.position.y = 0.05;
      wg.add(base);

      group.add(wg);
    };

    // Helper: corridor-facing architectural glass wall with aluminum mullions + real doorway
    const addCorridorGlassWall = (len: number, h: number, zPos: number) => {
      const doorW = 1.15;
      const sideW = Math.max(0.4, (len - doorW) / 2);

      for (const side of [-1, 1]) {
        const cx = side * (len / 2 - sideW / 2);
        // Low knee-wall sill (0.35m) + glass partition above
        const sill = new THREE.Mesh(new THREE.BoxGeometry(sideW, 0.24, wallT), bank.darkSteel);
        sill.position.set(cx, 0.12, zPos);
        group.add(sill);

        const glass = new THREE.Mesh(
          new THREE.BoxGeometry(sideW, Math.max(0.4, h - 0.3), 0.035),
          room.type === 'CABIN' && access === 'RESTRICTED'
            ? bank.frostedGlass
            : bank.glassPartition,
        );
        glass.position.set(cx, 0.24 + (h - 0.3) / 2, zPos);
        group.add(glass);

        // Top transom frame
        const topBar = new THREE.Mesh(new THREE.BoxGeometry(sideW, 0.06, wallT * 0.8), bank.darkSteel);
        topBar.position.set(cx, h - 0.03, zPos);
        group.add(topBar);

        // Mid mullion post
        if (sideW > 1.8) {
          const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.05, h, 0.07), bank.darkSteel);
          mullion.position.set(cx, h / 2, zPos);
          group.add(mullion);
        }
      }

      const door = createOfficeDoor({
        access,
        width: doorW,
        height: Math.min(2.35, h),
        isCabin: room.type === 'CABIN',
      });
      door.position.set(0, 0, zPos);
      door.userData = { hitType: 'door', roomId: room.id };
      group.add(door);
    };

    // Helper: exterior daylight window wall (used on non-door North/South wall in interior view!)
    const addWindowWall = (len: number, h: number, zPos: number) => {
      // Lower architectural window sill wall (0.72m)
      const sill = new THREE.Mesh(new THREE.BoxGeometry(len, 0.72, wallT), solidWallMat);
      sill.position.set(0, 0.36, zPos);
      sill.receiveShadow = true;
      group.add(sill);

      // Upper header beam
      const header = new THREE.Mesh(new THREE.BoxGeometry(len, 0.32, wallT), solidWallMat);
      header.position.set(0, h - 0.16, zPos);
      group.add(header);

      // Clear panoramic daylight window panes + dark aluminum mullions
      const glassH = Math.max(0.5, h - 1.04);
      const glass = new THREE.Mesh(
        new THREE.BoxGeometry(len - 0.2, glassH, 0.03),
        bank.glassPartition,
      );
      glass.position.set(0, 0.72 + glassH / 2, zPos);
      group.add(glass);

      const bayCount = Math.max(2, Math.round(len / 1.8));
      for (let i = 0; i <= bayCount; i += 1) {
        const mx = -len / 2 + (i / bayCount) * len;
        const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.055, h, wallT + 0.02), bank.darkSteel);
        mullion.position.set(mx, h / 2, zPos);
        group.add(mullion);
      }
    };

    // West & East walls
    addSolidWall(depth, wallH, -width / 2, 0, Math.PI / 2);
    addSolidWall(depth, wallH, width / 2, 0, Math.PI / 2);

    if (doorEdge === 'south') {
      // North wall: panoramic daylight windows in interior view, solid low wall in cutaway floorplan
      if (isInterior) {
        addWindowWall(width, wallH, -depth / 2);
      } else {
        addSolidWall(width, wallH, 0, -depth / 2, 0);
      }
      // South wall: corridor glass partition + real doorway
      addCorridorGlassWall(width, isInterior ? wallH : 1.15, depth / 2);
    } else {
      addCorridorGlassWall(width, isInterior ? wallH : 1.15, -depth / 2);
      if (isInterior) {
        addWindowWall(width, wallH, depth / 2);
      } else {
        addSolidWall(width, wallH * 0.9, 0, depth / 2, 0);
      }
    }

    // Interior view architectural ceiling light fixtures (recessed linear LED bars)
    if (isInterior) {
      const fixtureRows = Math.max(1, Math.min(3, Math.round(width / 3.4)));
      for (let i = 0; i < fixtureRows; i += 1) {
        const fx =
          fixtureRows === 1 ? 0 : -width * 0.28 + (i / (fixtureRows - 1)) * (width * 0.56);
        const housing = new THREE.Mesh(
          new THREE.BoxGeometry(0.14, 0.05, Math.min(depth - 1.4, 3.6)),
          bank.darkSteel,
        );
        housing.position.set(fx, height - 0.14, 0);
        group.add(housing);

        const diffuser = new THREE.Mesh(
          new THREE.PlaneGeometry(0.11, Math.min(depth - 1.5, 3.5)),
          new THREE.MeshBasicMaterial({ color: '#FFFDF7' }),
        );
        diffuser.rotation.x = Math.PI / 2;
        diffuser.position.set(fx, height - 0.166, 0);
        group.add(diffuser);
      }
    }
  }

  // =========================================================================
  // 3. OFFICE FURNITURE (DESKS, TABLES, SOFAS, MONITORS, PLANTS, ART)
  // =========================================================================
  for (const item of plan.furniture) {
    group.add(buildFurnitureItem(item));
  }

  // =========================================================================
  // 4. INTERACTIVE REAL SEATS (CHAIRS + HOVER FLOOR HALOS + CLICK HITBOXES)
  // =========================================================================
  const seatHandles: SeatVisualHandle[] = [];
  // Skip per-chair shadow casting in high-density rooms (36–100 seats) to keep 60fps smooth on laptops & mobile
  const disableChairShadows =
    plan.seats.length > 36 || (!isInterior && plan.seats.length > 24);

  for (const seat of plan.seats) {
    const chair = createOfficeChair(seat.kind, seat.seatHeight);
    if (disableChairShadows) {
      chair.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          obj.castShadow = false;
        }
      });
    }
    chair.position.set(seat.x, 0, seat.z);
    chair.rotation.y = seat.rotationY;
    group.add(chair);

    // Subtle interactive floor ring under each chair (lights up on hover or when it's your seat!)
    const haloMat = new THREE.MeshBasicMaterial({
      color: '#2F8F5B',
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const haloMesh = new THREE.Mesh(new THREE.RingGeometry(0.31, 0.37, 28), haloMat);
    haloMesh.rotation.x = -Math.PI / 2;
    haloMesh.position.set(seat.x, 0.012, seat.z);
    group.add(haloMesh);

    // Invisible click/hover raycast cylinder centered on the chair seat
    const hitMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.36, 0.36, 1.05, 12),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
    );
    hitMesh.position.set(seat.x, 0.54, seat.z);
    hitMesh.userData = {
      hitType: 'seat',
      roomId: room.id,
      seatId: seat.id,
      seatLabel: seat.label,
    };
    group.add(hitMesh);

    seatHandles.push({
      seat,
      haloMesh,
      hitMesh,
      worldPosition: new THREE.Vector3(seat.x, 0, seat.z),
    });
  }

  return {
    group,
    plan,
    seatHandles,
    roomHitMesh: floorSlab,
    activeBorderMesh: borderProxy,
    doorLocalPos,
  };
}

/**
 * Adds a sunlit architectural city horizon skyline outside the office windows / veranda
 * while keeping the southern camera sightline completely open so towers never block the office.
 */
export function buildExteriorCityBackdrop(
  radius = 28,
  options?: { openSouthArc?: boolean },
): THREE.Group {
  const g = new THREE.Group();
  const openSouthArc = options?.openSouthArc ?? true;
  const buildingColors = ['#DCE3EC', '#CBD5E1', '#E2E6EC', '#BCC7D6', '#D5DCE5'];

  // Soft horizon ground plane far below office floor
  const horizonGround = new THREE.Mesh(
    new THREE.CircleGeometry(radius * 3.4, 48),
    new THREE.MeshStandardMaterial({ color: '#DDE4EA', roughness: 1 }),
  );
  horizonGround.rotation.x = -Math.PI / 2;
  horizonGround.position.y = -6.0;
  g.add(horizonGround);

  // Subtle distant architectural glass towers framing the North/East/West skyline
  const count = 28;
  for (let i = 0; i < count; i += 1) {
    const angle = (i / count) * Math.PI * 2;
    // Keep the southern (+Z) camera corridor completely unobstructed!
    if (openSouthArc && Math.sin(angle) > 0.05) {
      continue;
    }

    const dist = radius * 1.4 + (i % 3) * 8.5;
    const bw = 3.4 + (i % 4) * 1.5;
    const bd = 3.2 + ((i + 2) % 3) * 1.4;
    const bh = 7 + ((i * 5) % 13);

    const tower = new THREE.Mesh(
      new THREE.BoxGeometry(bw, bh, bd),
      new THREE.MeshStandardMaterial({
        color: buildingColors[i % buildingColors.length]!,
        roughness: 0.5,
        metalness: 0.12,
      }),
    );
    tower.position.set(Math.cos(angle) * dist, bh / 2 - 6.0, Math.sin(angle) * dist);
    g.add(tower);
  }

  return g;
}
