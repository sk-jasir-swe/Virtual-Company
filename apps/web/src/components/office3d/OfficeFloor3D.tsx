'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  Armchair,
  Compass,
  DoorClosed,
  Lock,
  Maximize2,
  Moon,
  RotateCcw,
  Sun,
  Users,
  X,
} from 'lucide-react';
import type { KnockRequestDTO, PresenceStateDTO, RoomDTO } from '@vo/shared';
import type { WingFilter } from '@/components/office/OfficeFloorPlan';
import { assignOccupantsToSeats } from '@/components/office/roomGeometry';
import { cn } from '@/lib/cn';
import { createPottedPlant } from './furnitureBuilder';
import { animateHumanRig, buildRealisticHuman, type HumanRigHandle } from './humanBuilder';
import { buildOfficeFloor3DLayout } from './layout3d';
import { disposeMaterialBank, getMaterialBank } from './materials';
import { buildExteriorCityBackdrop, buildRoom3D, type BuiltRoom3D } from './roomBuilder';

interface OfficeFloor3DProps {
  companyName: string;
  rooms: RoomDTO[];
  occupantsByRoom: Map<string, PresenceStateDTO[]>;
  corridorMembers: PresenceStateDTO[];
  selfMembershipId: string;
  activeRoomId: string | null;
  outgoingKnock: KnockRequestDTO | null;
  incomingKnocks: KnockRequestDTO[];
  highlightedRoomId: string | null;
  zoneFilter: WingFilter;
  seatOverridesByRoom: Record<string, Record<string, string>>;
  recentActivity: string | null;
  isVisible?: boolean;
  onEnterRoom: (roomId: string) => void;
  onZoomIntoRoom: (roomId: string) => void;
  onKnockRoom: (roomId: string, note: string) => void;
  onCancelKnock: () => void;
  onRestrictedRoomClick?: (room: RoomDTO) => void;
  onFallbackTo2D?: () => void;
}

export function OfficeFloor3D({
  companyName,
  rooms,
  occupantsByRoom,
  corridorMembers,
  selfMembershipId,
  activeRoomId,
  outgoingKnock,
  incomingKnocks,
  highlightedRoomId,
  zoneFilter,
  seatOverridesByRoom,
  recentActivity,
  isVisible = true,
  onEnterRoom,
  onZoomIntoRoom,
  onKnockRoom,
  onCancelKnock,
  onRestrictedRoomClick,
  onFallbackTo2D,
}: OfficeFloor3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const plaqueRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  const [lightingMood, setLightingMood] = useState<'daylight' | 'evening'>('daylight');
  const [hoveredRoomId, setHoveredRoomId] = useState<string | null>(null);
  const [knockRoomTarget, setKnockRoomTarget] = useState<RoomDTO | null>(null);
  const [knockNote, setKnockNote] = useState('');
  const [webglError, setWebglError] = useState<string | null>(null);

  // Architectural fingerprint — only rebuild WebGL scene when room geometry/seats actually change
  const roomsStructureKey = useMemo(
    () =>
      rooms
        .map(
          (r) =>
            `${r.id}:${r.type}:${r.zone}:${r.seatCount}:${r.layout.gridX},${r.layout.gridY}`,
        )
        .join('|'),
    [rooms],
  );

  const roomsRef = useRef(rooms);
  roomsRef.current = rooms;

  const roomsById = useMemo(() => new Map(rooms.map((r) => [r.id, r])), [rooms]);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const floorLayout = useMemo(() => buildOfficeFloor3DLayout(roomsRef.current), [roomsStructureKey]);

  // Presence fingerprint of seated & corridor humans
  const presenceKey = useMemo(() => {
    const tokens: string[] = [];
    for (const pr of floorLayout.placedRooms) {
      const occs = occupantsByRoom.get(pr.room.id) ?? [];
      const overrides = seatOverridesByRoom[pr.room.id] ?? {};
      const assign = assignOccupantsToSeats(pr.room, occs, overrides);
      for (const seat of pr.plan.seats) {
        const p = assign.occupantBySeatId[seat.id];
        if (p) {
          tokens.push(
            `${pr.room.id}:${seat.id}:${p.membershipId}:${JSON.stringify(p.avatarConfig ?? null)}`,
          );
        }
      }
      for (const st of assign.overflow) {
        tokens.push(
          `${pr.room.id}:standing:${st.membershipId}:${JSON.stringify(st.avatarConfig ?? null)}`,
        );
      }
    }
    for (const c of corridorMembers) {
      tokens.push(`corridor:${c.membershipId}:${JSON.stringify(c.avatarConfig ?? null)}`);
    }
    return tokens.join('|');
  }, [floorLayout.placedRooms, occupantsByRoom, corridorMembers, seatOverridesByRoom]);

  const stateRef = useRef({
    roomsById,
    occupantsByRoom,
    corridorMembers,
    selfMembershipId,
    activeRoomId,
    highlightedRoomId,
    outgoingKnock,
    seatOverridesByRoom,
    lightingMood,
    isVisible,
    onEnterRoom,
    onZoomIntoRoom,
    onRestrictedRoomClick,
  });
  stateRef.current = {
    roomsById,
    occupantsByRoom,
    corridorMembers,
    selfMembershipId,
    activeRoomId,
    highlightedRoomId,
    outgoingKnock,
    seatOverridesByRoom,
    lightingMood,
    isVisible,
    onEnterRoom,
    onZoomIntoRoom,
    onRestrictedRoomClick,
  };

  const controllerRef = useRef<{
    rebuildPeople: () => void;
    applyLighting: (mood: 'daylight' | 'evening') => void;
    focusWing: (wing: WingFilter) => void;
    focusRoom: (roomId: string) => void;
    setVisible: (visible: boolean) => void;
  } | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    // Ensure no stale textures from a previous WebGL context remain in the material bank
    disposeMaterialBank();

    const isMobileGpu =
      window.innerWidth < 768 ||
      (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isMobileGpu,
        powerPreference: isMobileGpu ? 'default' : 'high-performance',
      });
    } catch {
      try {
        renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'default' });
      } catch {
        setWebglError('WebGL 3D context is unavailable on this browser.');
        return;
      }
    }

    let viewW = container.clientWidth || 960;
    let viewH = container.clientHeight || 620;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobileGpu ? 1.25 : 1.5));
    renderer.setSize(viewW, viewH);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = isMobileGpu ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.style.touchAction = 'none';

    const onContextLost = (e: Event) => {
      e.preventDefault();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost, false);

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;

    const buildingSpan = Math.max(floorLayout.buildingWidth, floorLayout.buildingDepth);
    const initialAspect = viewW / Math.max(1, viewH);
    const camera = new THREE.PerspectiveCamera(
      initialAspect < 0.9 ? 48 : 40,
      initialAspect,
      0.2,
      Math.max(240, buildingSpan * 6),
    );

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI * 0.44;
    controls.minPolarAngle = 0.28;
    controls.minDistance = 8;
    controls.maxDistance = buildingSpan * 3.6;

    // Exterior city backdrop framing the North/East/West skyline (south camera sightline kept open)
    const city = buildExteriorCityBackdrop(
      Math.max(floorLayout.buildingWidth, floorLayout.buildingDepth) * 1.05,
      { openSouthArc: true },
    );
    scene.add(city);

    const bank = getMaterialBank();

    // =========================================================================
    // CONNECTED COMPANY OFFICE BUILDING SLAB, RECEPTION CORRIDOR & GALLERY
    // =========================================================================
    const baseSlab = new THREE.Mesh(
      new THREE.BoxGeometry(floorLayout.buildingWidth, 0.36, floorLayout.buildingDepth),
      new THREE.MeshStandardMaterial({ color: '#332E29', roughness: 0.72 }),
    );
    baseSlab.position.y = -0.29;
    baseSlab.receiveShadow = true;
    scene.add(baseSlab);

    // Honed terrazzo floor under the entire corridor & interior walkways
    const terrazzoMat = bank.terrazzoFloor.clone();
    if (terrazzoMat.map) {
      terrazzoMat.map = terrazzoMat.map.clone();
      terrazzoMat.map.repeat.set(
        Math.max(2, floorLayout.buildingWidth / 2.6),
        Math.max(2, floorLayout.buildingDepth / 2.6),
      );
      terrazzoMat.map.needsUpdate = true;
    }
    const corridorFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(floorLayout.buildingWidth - 0.5, floorLayout.buildingDepth - 0.5),
      terrazzoMat,
    );
    corridorFloor.rotation.x = -Math.PI / 2;
    corridorFloor.position.y = -0.098;
    corridorFloor.receiveShadow = true;
    scene.add(corridorFloor);

    // Reception desk & greenery along the main east-west corridor
    const receptionDesk = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 1.04, 0.72),
      bank.walnutWood,
    );
    receptionDesk.position.set(-floorLayout.buildingWidth * 0.35, 0.52, floorLayout.corridorZ);
    receptionDesk.castShadow = true;
    receptionDesk.receiveShadow = true;
    scene.add(receptionDesk);

    const receptionTop = new THREE.Mesh(
      new THREE.BoxGeometry(2.48, 0.05, 0.78),
      bank.ceramicWhite,
    );
    receptionTop.position.set(-floorLayout.buildingWidth * 0.35, 1.06, floorLayout.corridorZ);
    scene.add(receptionTop);

    // Corridor indoor trees
    for (const tx of [-floorLayout.buildingWidth * 0.44, floorLayout.buildingWidth * 0.44]) {
      const tree = createPottedPlant(1.25);
      tree.position.set(tx, 0, floorLayout.corridorZ);
      scene.add(tree);
    }

    // Build every company room in 3D cutaway mode with its real seatCount chairs & desks
    const builtRooms = new Map<string, BuiltRoom3D>();
    const hitMeshes: THREE.Object3D[] = [];

    for (const pr of floorLayout.placedRooms) {
      const built = buildRoom3D(pr.plan, 'floorplan', {
        isCurrentRoom: pr.room.id === stateRef.current.activeRoomId,
        isHighlighted: pr.room.id === stateRef.current.highlightedRoomId,
      });
      built.group.position.set(pr.worldX, 0, pr.worldZ);
      scene.add(built.group);
      builtRooms.set(pr.room.id, built);
      hitMeshes.push(built.roomHitMesh);
    }

    // Lighting rig
    const hemi = new THREE.HemisphereLight('#F9FBFF', '#C4B39D', 0.9);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight('#FFF5E3', 1.45);
    sun.position.set(16, 26, -14);
    sun.castShadow = true;
    sun.shadow.mapSize.set(isMobileGpu ? 512 : 1024, isMobileGpu ? 512 : 1024);
    const extent = Math.max(floorLayout.buildingWidth, floorLayout.buildingDepth) * 0.72;
    sun.shadow.camera.left = -extent;
    sun.shadow.camera.right = extent;
    sun.shadow.camera.top = extent;
    sun.shadow.camera.bottom = -extent;
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = Math.max(75, buildingSpan * 2.2);
    sun.shadow.bias = -0.0005;
    scene.add(sun);

    const fill = new THREE.DirectionalLight('#D6E5F5', 0.38);
    fill.position.set(-14, 14, 18);
    scene.add(fill);

    const floorFogNear = Math.max(58, buildingSpan * 1.5);
    const floorFogFar = Math.max(175, buildingSpan * 4.5);

    const applyLighting = (mood: 'daylight' | 'evening') => {
      if (mood === 'evening') {
        scene.background = new THREE.Color('#19202C');
        scene.fog = new THREE.Fog('#19202C', floorFogNear, floorFogFar);
        hemi.intensity = 0.55;
        hemi.color.set('#89A4CC');
        sun.intensity = 0.72;
        sun.color.set('#FFD8A6');
        renderer.toneMappingExposure = 1.02;
      } else {
        scene.background = new THREE.Color('#E3E6EC');
        scene.fog = new THREE.Fog('#E3E6EC', floorFogNear + 10, floorFogFar + 20);
        hemi.intensity = 0.92;
        hemi.color.set('#F9FBFF');
        sun.intensity = 1.45;
        sun.color.set('#FFF5E3');
        renderer.toneMappingExposure = 1.08;
      }
    };
    applyLighting(stateRef.current.lightingMood);

    // =========================================================================
    // ALL LIVE 3D HUMANS (SEATED IN ROOMS + STANDING IN RECEPTION CORRIDOR)
    // =========================================================================
    const peopleGroup = new THREE.Group();
    scene.add(peopleGroup);
    let humanRigs: Array<{ rig: HumanRigHandle; roomId: string | null }> = [];

    const rebuildPeople = () => {
      while (peopleGroup.children.length > 0) {
        peopleGroup.remove(peopleGroup.children[0]!);
      }
      humanRigs = [];

      const {
        occupantsByRoom: byRoom,
        corridorMembers: hallway,
        seatOverridesByRoom: overridesMap,
        selfMembershipId: selfId,
      } = stateRef.current;

      const addPresenceRing = (rigRoot: THREE.Group, isSelfMember: boolean) => {
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(0.32, 0.44, 24),
          new THREE.MeshBasicMaterial({
            color: isSelfMember ? '#2F8F5B' : '#3B82F6',
            transparent: true,
            opacity: isSelfMember ? 0.78 : 0.48,
            side: THREE.DoubleSide,
          }),
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.025;
        rigRoot.add(ring);
      };

      const overviewHumanScale = isMobileGpu ? 1.24 : 1.12;

      for (const pr of floorLayout.placedRooms) {
        const occs = byRoom.get(pr.room.id) ?? [];
        if (occs.length === 0) continue;
        const assign = assignOccupantsToSeats(pr.room, occs, overridesMap[pr.room.id] ?? {});

        for (const seat of pr.plan.seats) {
          const person = assign.occupantBySeatId[seat.id];
          if (!person) continue;
          const isSelfMember = person.membershipId === selfId;
          const rig = buildRealisticHuman({
            person,
            seatKind: seat.kind,
            seatHeight: seat.seatHeight,
            seatId: seat.id,
            isSelf: isSelfMember,
          });
          rig.root.scale.setScalar(overviewHumanScale);
          addPresenceRing(rig.root, isSelfMember);
          rig.root.position.set(pr.worldX + seat.x, 0, pr.worldZ + seat.z);
          rig.root.rotation.y = seat.rotationY;
          peopleGroup.add(rig.root);
          humanRigs.push({ rig, roomId: pr.room.id });
        }

        // Standing overflow visitors inside full rooms (e.g. CEO, CTO, HR)
        assign.overflow.forEach((person, idx) => {
          const isSelfMember = person.membershipId === selfId;
          const rig = buildRealisticHuman({
            person,
            seatKind: 'standing',
            isSelf: isSelfMember,
          });
          rig.root.scale.setScalar(overviewHumanScale);
          addPresenceRing(rig.root, isSelfMember);
          const halfW = Math.max(1.2, pr.plan.width * 0.36);
          const halfD = Math.max(1.0, pr.plan.depth * 0.38);
          const rowCount = Math.min(6, assign.overflow.length);
          const span = Math.min(halfW * 1.6, Math.max(0, (rowCount - 1) * 0.78));
          const sx =
            idx < 6
              ? rowCount === 1
                ? 0
                : -span / 2 + (idx / Math.max(1, rowCount - 1)) * span
              : ((idx - 6) % 2 === 0 ? -1 : 1) * halfW;
          const sz = idx < 6 ? halfD : halfD - 0.75 - Math.floor((idx - 6) / 2) * 0.75;
          rig.root.position.set(pr.worldX + sx, 0, pr.worldZ + sz);
          rig.root.rotation.y = Math.atan2(-sx, -sz);
          peopleGroup.add(rig.root);
          humanRigs.push({ rig, roomId: pr.room.id });
        });
      }

      // Corridor walkers (online employees currently in the main reception hallway)
      hallway.slice(0, 12).forEach((person, idx) => {
        const isSelfMember = person.membershipId === selfId;
        const rig = buildRealisticHuman({
          person,
          seatKind: 'standing',
          isSelf: isSelfMember,
        });
        rig.root.scale.setScalar(overviewHumanScale);
        addPresenceRing(rig.root, isSelfMember);
        const spread = Math.min(floorLayout.buildingWidth * 0.55, hallway.length * 1.15);
        const hx =
          hallway.length === 1
            ? 0
            : -spread / 2 + (idx / Math.max(1, hallway.length - 1)) * spread;
        const hz = floorLayout.corridorZ + (idx % 2 === 0 ? -0.45 : 0.45);
        rig.root.position.set(hx, 0, hz);
        rig.root.rotation.y = idx % 2 === 0 ? 0.3 : Math.PI - 0.3;
        peopleGroup.add(rig.root);
        humanRigs.push({ rig, roomId: null });
      });
    };
    rebuildPeople();

    // Aspect-ratio-aware architectural cutaway framing: fits the whole HQ generously from 320px phones to 4K monitors
    const computeOverviewDistance = (w: number, h: number) => {
      const aspect = Math.max(0.45, w / Math.max(1, h));
      const vFov = THREE.MathUtils.degToRad(camera.fov);
      const tanHalfV = Math.tan(vFov / 2);
      const tanHalfH = tanHalfV * aspect;
      const projectedDepth = floorLayout.buildingDepth * 0.84 + 2.8;
      const distV = projectedDepth / (2 * tanHalfV * 0.8);
      const distH = floorLayout.buildingWidth / (2 * tanHalfH * 0.86);
      return Math.max(16, Math.max(distV, distH) * 1.05);
    };

    const CAM_DIR_Y = 0.8;
    const CAM_DIR_Z = 0.6;
    const initialDist = computeOverviewDistance(viewW, viewH);
    const desiredCam = new THREE.Vector3(0, initialDist * CAM_DIR_Y, initialDist * CAM_DIR_Z);
    const desiredTarget = new THREE.Vector3(0, 0, 0);
    let isCameraGliding = false;
    let userManuallyOrbited = false;

    camera.position.copy(desiredCam);
    controls.target.copy(desiredTarget);
    controls.update();

    const focusWing = (wing: WingFilter) => {
      userManuallyOrbited = false;
      if (wing === 'ALL') {
        const d = computeOverviewDistance(viewW, viewH);
        desiredCam.set(0, d * CAM_DIR_Y, d * CAM_DIR_Z);
        desiredTarget.set(0, 0, 0);
        isCameraGliding = true;
        return;
      }
      const subset = floorLayout.placedRooms.filter((pr) => pr.wing === wing);
      if (subset.length === 0) return;
      let minX = Infinity;
      let maxX = -Infinity;
      let minZ = Infinity;
      let maxZ = -Infinity;
      for (const r of subset) {
        minX = Math.min(minX, r.worldX - r.plan.width / 2);
        maxX = Math.max(maxX, r.worldX + r.plan.width / 2);
        minZ = Math.min(minZ, r.worldZ - r.plan.depth / 2);
        maxZ = Math.max(maxZ, r.worldZ + r.plan.depth / 2);
      }
      const cx = (minX + maxX) / 2;
      const cz = (minZ + maxZ) / 2;
      const subW = Math.max(10, maxX - minX + 3);
      const subD = Math.max(8, maxZ - minZ + 3);
      const aspect = Math.max(0.45, viewW / Math.max(1, viewH));
      const tanHalfV = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
      const distV = (subD * 0.84 + 2) / (2 * tanHalfV * 0.78);
      const distH = subW / (2 * tanHalfV * aspect * 0.84);
      const d = Math.max(12, Math.max(distV, distH) * 1.08);
      desiredTarget.set(cx, 0.2, cz);
      desiredCam.set(cx, d * 0.78, cz + d * 0.62);
      isCameraGliding = true;
    };

    const focusRoom = (roomId: string) => {
      const pr = floorLayout.placedRooms.find((r) => r.room.id === roomId);
      if (!pr) return;
      desiredTarget.set(pr.worldX, 0.4, pr.worldZ);
      desiredCam.set(pr.worldX + 2.5, 9.6, pr.worldZ + 8.5);
      isCameraGliding = true;
    };

    // Raycasting for clicking / hovering rooms in the 3D company building
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDown = { x: 0, y: 0 };
    let localHoveredRoomId: string | null = null;

    const getRoomUnderPointer = (clientX: number, clientY: number): RoomDTO | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(hitMeshes, false);
      const rid = hits[0]?.object?.userData?.roomId as string | undefined;
      if (!rid) return null;
      return (
        stateRef.current.roomsById.get(rid) ??
        floorLayout.placedRooms.find((r) => r.room.id === rid)?.room ??
        null
      );
    };

    let moveRafId = 0;
    let pendingMovePos: { x: number; y: number } | null = null;

    const onPointerDown = (e: PointerEvent) => {
      pointerDown = { x: e.clientX, y: e.clientY };
      isCameraGliding = false;
    };

    const onControlStart = () => {
      userManuallyOrbited = true;
      isCameraGliding = false;
    };
    controls.addEventListener('start', onControlStart);

    const onPointerMove = (e: PointerEvent) => {
      pendingMovePos = { x: e.clientX, y: e.clientY };
      if (moveRafId) return;
      moveRafId = requestAnimationFrame(() => {
        moveRafId = 0;
        if (!pendingMovePos) return;
        const room = getRoomUnderPointer(pendingMovePos.x, pendingMovePos.y);
        const nextId = room?.id ?? null;
        if (nextId !== localHoveredRoomId) {
          localHoveredRoomId = nextId;
          setHoveredRoomId(nextId);
          const access = room ? (room.effectiveAccess ?? room.defaultAccess) : null;
          renderer.domElement.style.cursor = !room
            ? 'grab'
            : access === 'RESTRICTED'
              ? 'not-allowed'
              : 'pointer';
        }
      });
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!stateRef.current.isVisible) return;
      if (Math.hypot(e.clientX - pointerDown.x, e.clientY - pointerDown.y) > 12) return;
      const room = getRoomUnderPointer(e.clientX, e.clientY);
      if (!room) return;

      const {
        activeRoomId: currActive,
        outgoingKnock: currKnock,
        onEnterRoom: enterFn,
        onZoomIntoRoom: zoomFn,
        onRestrictedRoomClick: restrictedFn,
      } = stateRef.current;

      if (room.id === currActive) {
        zoomFn(room.id);
        return;
      }
      const access = room.effectiveAccess ?? room.defaultAccess;
      if (access === 'RESTRICTED') {
        restrictedFn?.(room);
        return;
      }
      if (access === 'KNOCK_REQUIRED') {
        if (currKnock?.roomId !== room.id) {
          setKnockNote('');
          setKnockRoomTarget(room);
        }
        return;
      }
      enterFn(room.id);
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    const resizeObserver = new ResizeObserver(() => {
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w <= 0 || h <= 0) return;
      viewW = w;
      viewH = h;
      const aspect = w / h;
      camera.fov = aspect < 0.9 ? 48 : 40;
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      if (!userManuallyOrbited && !isCameraGliding) {
        const d = computeOverviewDistance(w, h);
        camera.position.set(0, d * CAM_DIR_Y, d * CAM_DIR_Z);
        controls.target.set(0, 0, 0);
        controls.update();
      }
    });
    resizeObserver.observe(container);

    // 60fps animation & floating room plaque projection (pauses automatically when hidden)
    const clock = new THREE.Clock();
    const proj = new THREE.Vector3();
    let rafId = 0;
    let loopRunning = false;

    const animate = () => {
      if (!stateRef.current.isVisible) {
        loopRunning = false;
        rafId = 0;
        return;
      }
      rafId = requestAnimationFrame(animate);
      const elapsed = clock.getElapsedTime();
      const {
        occupantsByRoom: byRoom,
        activeRoomId: currActive,
        highlightedRoomId: currHighlight,
      } = stateRef.current;

      // Update room floor highlight borders (active room = emerald, hovered/located = warm amber/blue)
      for (const [rid, built] of builtRooms.entries()) {
        const mat = built.activeBorderMesh.material as THREE.MeshBasicMaterial;
        if (rid === currActive) {
          mat.color.set('#2F8F5B');
          mat.opacity = 0.85;
        } else if (rid === currHighlight) {
          mat.color.set('#3B82F6');
          mat.opacity = 0.72 + Math.sin(elapsed * 5) * 0.2;
        } else if (rid === localHoveredRoomId) {
          mat.color.set('#C9822B');
          mat.opacity = 0.58;
        } else {
          mat.opacity = 0;
        }
      }

      // Animate all seated & standing humans
      for (const { rig, roomId } of humanRigs) {
        const list = roomId ? (byRoom.get(roomId) ?? []) : stateRef.current.corridorMembers;
        const person = list.find((p) => p.membershipId === rig.membershipId);
        animateHumanRig(rig, elapsed, {
          isSpeaking: Boolean(person && person.isSpeaking && !person.isMuted),
          status: person?.status ?? 'AVAILABLE',
        });
      }

      if (isCameraGliding) {
        camera.position.lerp(desiredCam, 0.075);
        controls.target.lerp(desiredTarget, 0.075);
        if (
          camera.position.distanceTo(desiredCam) < 0.15 &&
          controls.target.distanceTo(desiredTarget) < 0.15
        ) {
          isCameraGliding = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      // Project crisp HTML room plaques cleanly above each 3D room (using cached dimensions — zero reflow!)
      for (const pr of floorLayout.placedRooms) {
        const el = plaqueRefs.current.get(pr.room.id);
        if (!el) continue;

        proj.set(pr.worldX, 2.05, pr.worldZ - pr.plan.depth * 0.22);
        proj.project(camera);

        if (proj.z > 1 || proj.z < -1) {
          el.style.opacity = '0';
          el.style.pointerEvents = 'none';
          continue;
        }

        const sx = (proj.x * 0.5 + 0.5) * viewW;
        const sy = (-proj.y * 0.5 + 0.5) * viewH;

        if (sx < 24 || sx > viewW - 24 || sy < 34 || sy > viewH - 22) {
          el.style.opacity = '0';
          el.style.pointerEvents = 'none';
          continue;
        }

        el.style.opacity = '1';
        el.style.pointerEvents = 'auto';
        el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
      }
    };

    const setVisible = (visible: boolean) => {
      if (visible && !loopRunning) {
        const w = container.clientWidth;
        const h = container.clientHeight;
        if (w > 0 && h > 0 && (w !== viewW || h !== viewH)) {
          viewW = w;
          viewH = h;
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h);
        }
        loopRunning = true;
        animate();
      } else if (!visible && rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
        loopRunning = false;
      }
    };

    controllerRef.current = {
      rebuildPeople,
      applyLighting,
      focusWing,
      focusRoom,
      setVisible,
    };

    if (stateRef.current.isVisible) {
      loopRunning = true;
      animate();
    }

    return () => {
      cancelAnimationFrame(rafId);
      if (moveRafId) cancelAnimationFrame(moveRafId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      window.removeEventListener('pointerup', onPointerUp);
      controls.removeEventListener('start', onControlStart);
      controls.dispose();
      envTex.dispose();
      pmrem.dispose();
      disposeMaterialBank();
      renderer.dispose();
      controllerRef.current = null;
    };
  }, [roomsStructureKey, floorLayout]);

  useEffect(() => {
    controllerRef.current?.setVisible(isVisible);
  }, [isVisible]);

  useEffect(() => {
    controllerRef.current?.rebuildPeople();
  }, [presenceKey]);

  useEffect(() => {
    controllerRef.current?.applyLighting(lightingMood);
  }, [lightingMood]);

  useEffect(() => {
    controllerRef.current?.focusWing(zoneFilter);
  }, [zoneFilter]);

  useEffect(() => {
    if (highlightedRoomId) {
      controllerRef.current?.focusRoom(highlightedRoomId);
    }
  }, [highlightedRoomId]);

  const knocksByRoomId = useMemo(() => {
    const map = new Map<string, KnockRequestDTO[]>();
    for (const k of incomingKnocks) {
      const arr = map.get(k.roomId) ?? [];
      arr.push(k);
      map.set(k.roomId, arr);
    }
    return map;
  }, [incomingKnocks]);

  if (webglError) {
    return (
      <div className="flex-1 min-h-0 flex items-center justify-center p-4">
        <div className="max-w-sm rounded-lg border border-paper-300 bg-white p-6 text-center shadow-room space-y-3">
          <p className="text-sm font-semibold text-ink-900">3D View Unavailable on This Device</p>
          <p className="text-xs text-ink-500 leading-relaxed">{webglError}</p>
          {onFallbackTo2D && (
            <button
              type="button"
              onClick={onFallbackTo2D}
              className="inline-flex items-center justify-center rounded-md bg-ink-900 px-4 py-2 text-xs font-medium text-paper-50 hover:bg-ink-700 transition-colors"
            >
              Switch to 2D Floor Plan
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full h-full flex-1 min-h-0 max-w-[2400px] flex flex-col gap-1.5">
      {/* Subtle 3D Navigation Legend Strip */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-ink-500">
        <div className="flex items-center gap-2 min-w-0">
          <Compass className="h-3.5 w-3.5 text-ink-400 shrink-0" />
          <span className="truncate sm:whitespace-normal">
            Explore <strong>{companyName}</strong> in 3D · Tap any room to walk in &amp; sit.
          </span>
        </div>
        {recentActivity && (
          <span className="font-mono text-[10px] text-studio-emerald bg-[#ECF6F0] border border-[#C9E5D5] rounded px-2 py-0.5 truncate max-w-full">
            {recentActivity}
          </span>
        )}
      </div>

      {/* Main Full-Building 3D Cutaway Viewport — 100% pure flex fill, zero bottom clipping on any viewport */}
      <div className="relative flex-1 min-h-[220px] w-full rounded-lg border-2 border-[#38332D] bg-[#24221F] overflow-hidden shadow-[0_18px_48px_rgba(26,25,23,0.16)] select-none">
        <div ref={containerRef} className="w-full h-full" />

        {/* Projected Floating Architectural Room Plaques */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden z-10">
          {floorLayout.placedRooms.map((pr) => {
            const room = roomsById.get(pr.room.id) ?? pr.room;
            const occs = occupantsByRoom.get(room.id) ?? [];
            const isCurrent = activeRoomId === room.id;
            const isHovered = hoveredRoomId === room.id;
            const access = room.effectiveAccess ?? room.defaultAccess;
            const activeSpeakers = occs.filter((o) => o.isSpeaking && !o.isMuted);
            const isKnockingThis = outgoingKnock?.roomId === room.id;
            const incomingCount = knocksByRoomId.get(room.id)?.length ?? 0;

            return (
              <div
                key={room.id}
                ref={(el) => {
                  if (el) plaqueRefs.current.set(room.id, el);
                  else plaqueRefs.current.delete(room.id);
                }}
                style={{ opacity: 0, left: 0, top: 0 }}
                onClick={(e) => {
                  e.stopPropagation();
                  if (isCurrent) {
                    onZoomIntoRoom(room.id);
                  } else if (access === 'RESTRICTED') {
                    onRestrictedRoomClick?.(room);
                    return;
                  } else if (access === 'KNOCK_REQUIRED') {
                    if (!isKnockingThis) {
                      setKnockNote('');
                      setKnockRoomTarget(room);
                    }
                  } else {
                    onEnterRoom(room.id);
                  }
                }}
                className={cn(
                  'absolute cursor-pointer rounded-md border px-1.5 py-0.5 sm:px-2 sm:py-1 shadow-room backdrop-blur-md transition-all flex items-center gap-1 sm:gap-1.5 whitespace-nowrap',
                  isCurrent
                    ? 'bg-ink-900/95 border-[#58C48B] text-paper-50 scale-[1.03]'
                    : isHovered
                      ? 'bg-white border-ink-900 text-ink-900 scale-[1.03]'
                      : 'bg-white/95 border-black/15 text-ink-900 hover:bg-white',
                )}
              >
                <span className="font-semibold text-[9.5px] sm:text-[11px] leading-none">
                  {room.name}
                </span>

                {activeSpeakers.length > 0 && (
                  <span className="inline-flex items-center gap-0.5 rounded bg-studio-emerald/20 px-1 py-0.5 font-mono text-[8.5px] font-semibold text-studio-emerald">
                    <span className="h-1.5 w-1.5 rounded-full bg-studio-emerald animate-pulse" />
                    LIVE
                  </span>
                )}

                {access === 'RESTRICTED' && (
                  <Lock className="h-2.5 w-2.5 text-studio-brick shrink-0" />
                )}
                {access === 'KNOCK_REQUIRED' && !isCurrent && (
                  <DoorClosed className="h-2.5 w-2.5 text-studio-amber shrink-0" />
                )}

                <span
                  className={cn(
                    'hidden sm:inline-flex items-center gap-0.5 font-mono text-[9.5px]',
                    isCurrent ? 'text-paper-200' : 'text-ink-500',
                  )}
                >
                  <Armchair className="h-2.5 w-2.5 opacity-75" />
                  {occs.length}/{pr.plan.seatCount}
                </span>

                {isCurrent && (
                  <span className="ml-0.5 inline-flex items-center gap-0.5 rounded bg-[#2F8F5B] px-1.5 py-0.5 font-mono text-[8.5px] uppercase text-white">
                    <Maximize2 className="h-2 w-2" />
                    Inside
                  </span>
                )}

                {incomingCount > 0 && (
                  <span className="rounded bg-[#D9912E] px-1 py-0.5 font-mono text-[8.5px] text-white animate-pulse">
                    Knock
                  </span>
                )}
              </div>
            );
          })}
        </div>

        {/* Top-Left Lighting & Reset Camera Controls */}
        <div className="absolute top-2.5 left-2.5 sm:top-3 sm:left-3 z-20 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setLightingMood((m) => (m === 'daylight' ? 'evening' : 'daylight'))}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-ink-900/85 px-2 sm:px-2.5 py-1.5 text-[11px] font-medium text-paper-100 backdrop-blur-md hover:bg-ink-900 shadow-sm whitespace-nowrap"
          >
            {lightingMood === 'daylight' ? (
              <>
                <Sun className="h-3.5 w-3.5 text-[#F6C86E]" />
                <span className="hidden sm:inline">Daylight HQ</span>
              </>
            ) : (
              <>
                <Moon className="h-3.5 w-3.5 text-[#9BC4FF]" />
                <span className="hidden sm:inline">Evening Mode</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => controllerRef.current?.focusWing('ALL')}
            title="Reset 3D overview"
            className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-ink-900/85 px-2 sm:px-2.5 py-1.5 text-[11px] text-paper-200 backdrop-blur-md hover:bg-ink-900 hover:text-white shadow-sm whitespace-nowrap"
          >
            <RotateCcw className="h-3 w-3" />
            <span className="hidden sm:inline">Reset View</span>
          </button>
        </div>

        {/* Top-Right Hallway Status Pill */}
        <div className="pointer-events-none absolute top-2.5 right-2.5 sm:top-3 sm:right-3 z-20 inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-ink-900/85 px-2 sm:px-2.5 py-1.5 font-mono text-[10px] text-paper-100 backdrop-blur-md shadow-sm whitespace-nowrap">
          <Users className="h-3 w-3 text-[#7ED4A3]" />
          <span>
            {corridorMembers.length > 0
              ? `${corridorMembers.length} HALLWAY`
              : `${rooms.length} ROOMS`}
          </span>
        </div>

        {/* Outgoing Knock Active Banner */}
        {outgoingKnock && (
          <div className="absolute bottom-14 left-1/2 -translate-x-1/2 z-30 inline-flex items-center gap-2.5 rounded-md border border-[#D6A665] bg-[#FDF6E9]/95 px-3.5 py-2 text-xs text-[#8A500B] shadow-dock">
            <span>Knocking on {outgoingKnock.roomName}...</span>
            <button
              type="button"
              onClick={onCancelKnock}
              className="rounded bg-[#8A500B] px-2 py-0.5 text-[11px] font-medium text-white hover:bg-[#6E3E07]"
            >
              Cancel
            </button>
          </div>
        )}

        {/* Bottom Camera Controls Hint */}
        <div className="pointer-events-none absolute bottom-2.5 left-2.5 right-2.5 sm:bottom-3 sm:left-3 sm:right-3 z-20 flex flex-wrap items-center justify-between gap-2">
          <span className="hidden md:inline rounded-md border border-white/15 bg-ink-900/80 px-2.5 py-1 font-mono text-[9.5px] text-paper-200 backdrop-blur-md">
            DRAG TO ROTATE · RIGHT-DRAG TO PAN · SCROLL TO ZOOM
          </span>
          <span className="md:hidden rounded-md border border-white/15 bg-ink-900/80 px-2 py-1 font-mono text-[9.5px] text-paper-200 backdrop-blur-md">
            DRAG TO ORBIT · TAP ROOM
          </span>
          {activeRoomId && (
            <button
              type="button"
              onClick={() => onZoomIntoRoom(activeRoomId)}
              className="pointer-events-auto inline-flex items-center gap-1.5 rounded-md bg-[#2F8F5B] hover:bg-[#26784B] px-2.5 sm:px-3 py-1.5 text-[11px] font-semibold text-white shadow-dock transition-colors"
            >
              <Maximize2 className="h-3 w-3" />
              <span className="sm:hidden">Step Inside</span>
              <span className="hidden sm:inline">Step Inside Your 3D Room</span>
            </button>
          )}
        </div>

        {/* Floating Door-Knock Modal when clicking a Knock-Required Room in 3D */}
        {knockRoomTarget && (
          <div
            onClick={() => setKnockRoomTarget(null)}
            className="absolute inset-0 z-40 bg-ink-900/40 backdrop-blur-[2px] flex items-center justify-center p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-lg border-2 border-ink-900 bg-[#FAF9F5] p-4 shadow-dock space-y-3"
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-mono text-[9.5px] uppercase tracking-[0.08em] text-studio-amber">
                    Private Door · {knockRoomTarget.layout.roomCode}
                  </p>
                  <p className="text-sm font-semibold text-ink-900">
                    Knock on {knockRoomTarget.name}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setKnockRoomTarget(null)}
                  className="rounded p-1 text-ink-400 hover:bg-paper-200 hover:text-ink-900"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <input
                type="text"
                autoFocus
                maxLength={120}
                value={knockNote}
                onChange={(e) => setKnockNote(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    onKnockRoom(knockRoomTarget.id, knockNote.trim());
                    setKnockRoomTarget(null);
                  }
                  if (e.key === 'Escape') setKnockRoomTarget(null);
                }}
                placeholder="Quick note at the door (optional)"
                className="w-full rounded-md border border-paper-300 bg-white px-3 py-2 text-xs text-ink-900 focus:border-ink-900 focus:outline-none"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setKnockRoomTarget(null)}
                  className="rounded-md px-3 py-1.5 text-xs text-ink-600 hover:bg-paper-200"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onKnockRoom(knockRoomTarget.id, knockNote.trim());
                    setKnockRoomTarget(null);
                  }}
                  className="rounded-md bg-ink-900 px-3.5 py-1.5 text-xs font-medium text-paper-50 hover:bg-ink-700"
                >
                  Knock on door
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
