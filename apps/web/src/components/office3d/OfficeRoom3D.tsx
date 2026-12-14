'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  Armchair,
  BellRing,
  Check,
  Eye,
  MicOff,
  Moon,
  Orbit,
  RotateCcw,
  Sun,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { KnockRequestDTO, PresenceStateDTO, RoomDTO } from '@vo/shared';
import { Avatar } from '@/components/Avatar';
import { assignOccupantsToSeats } from '@/components/office/roomGeometry';
import { cn, STATUS_META } from '@/lib/cn';
import { animateHumanRig, buildRealisticHuman, type HumanRigHandle } from './humanBuilder';
import { buildRoom3DPlan } from './layout3d';
import { disposeMaterialBank } from './materials';
import { buildExteriorCityBackdrop, buildRoom3D, type SeatVisualHandle } from './roomBuilder';

export type RoomCameraMode = 'orbit' | 'seat-pov';
export type LightingMood = 'daylight' | 'evening';

interface OfficeRoom3DProps {
  room: RoomDTO;
  occupants: PresenceStateDTO[];
  selfMembershipId: string;
  incomingKnocks: KnockRequestDTO[];
  seatOverrides: Record<string, string>;
  participantVolumes: Record<string, number>;
  onSelectSeat: (seatId: string) => void;
  onVolumeChange: (membershipId: string, volume: number) => void;
  onRespondKnock: (knockId: string, roomId: string, decision: 'ACCEPT' | 'REJECT') => void;
  onBackToFloor: () => void;
  raisedHandsByMember?: Record<string, boolean>;
  activeReactionsByMember?: Record<string, { id: string; emoji: string }>;
  onSendReaction?: (emoji: string, raisedHand?: boolean) => void;
}

export function OfficeRoom3D({
  room,
  occupants,
  selfMembershipId,
  incomingKnocks,
  seatOverrides,
  participantVolumes,
  onSelectSeat,
  onVolumeChange,
  onRespondKnock,
  onBackToFloor,
  raisedHandsByMember = {},
  activeReactionsByMember = {},
  onSendReaction,
}: OfficeRoom3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const labelRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const hoverPillRef = useRef<HTMLDivElement | null>(null);
  const hoverPillLabelRef = useRef<HTMLSpanElement | null>(null);

  const [cameraMode, setCameraMode] = useState<RoomCameraMode>('orbit');
  const [lightingMood, setLightingMood] = useState<LightingMood>('daylight');
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);

  const roomStructureKey = `${room.id}:${room.type}:${room.seatCount}:${room.zone}`;
  const roomRef = useRef(room);
  roomRef.current = room;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const plan = useMemo(() => buildRoom3DPlan(roomRef.current, 'south'), [roomStructureKey]);
  const assignment = useMemo(
    () => assignOccupantsToSeats(room, occupants, seatOverrides),
    [room, occupants, seatOverrides],
  );

  // Latest reactive values read cleanly inside the 60fps animation loop without recreating WebGL context
  const stateRef = useRef({
    occupants,
    assignment,
    cameraMode,
    lightingMood,
    selfMembershipId,
    onSelectSeat,
    onBackToFloor,
  });
  stateRef.current = {
    occupants,
    assignment,
    cameraMode,
    lightingMood,
    selfMembershipId,
    onSelectSeat,
    onBackToFloor,
  };

  // Refs to imperative Three.js scene objects for smooth updates
  const sceneControlRef = useRef<{
    rebuildHumans: () => void;
    applyLighting: (mood: LightingMood) => void;
    resetCamera: (mode: RoomCameraMode) => void;
  } | null>(null);

  // Structural fingerprint of who is in which seat (or standing overflow) & their avatar config
  const seatingKey = useMemo(() => {
    const parts: string[] = [cameraMode];
    for (const seat of plan.seats) {
      const occ = assignment.occupantBySeatId[seat.id];
      if (!occ) continue;
      parts.push(
        `${seat.id}:${occ.membershipId}:${occ.fullName}:${JSON.stringify(occ.avatarConfig ?? null)}`,
      );
    }
    for (const st of assignment.overflow) {
      parts.push(
        `standing:${st.membershipId}:${st.fullName}:${JSON.stringify(st.avatarConfig ?? null)}`,
      );
    }
    return parts.join('|');
  }, [plan.seats, assignment.occupantBySeatId, assignment.overflow, cameraMode]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    // Dispose any prior context's textures so this room renderer binds fresh WebGL textures on mobile & desktop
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

    let viewW = container.clientWidth || 800;
    let viewH = container.clientHeight || 520;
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

    // Procedural architectural studio PMREM environment for crisp realistic glass & chrome reflections
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;

    const initialAspect = viewW / Math.max(1, viewH);
    const camera = new THREE.PerspectiveCamera(
      initialAspect < 0.9 ? 54 : 46,
      initialAspect,
      0.1,
      140,
    );

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.075;
    controls.maxPolarAngle = Math.PI * 0.485;
    controls.minPolarAngle = 0.25;
    controls.minDistance = 2.0;
    controls.maxDistance = Math.max(plan.width, plan.depth) * 1.9;

    const roomSpan = Math.max(plan.width, plan.depth);

    // Exterior city skyline visible through daylight windows & veranda terrace
    const backdrop = buildExteriorCityBackdrop(Math.max(26, roomSpan * 1.6));
    scene.add(backdrop);

    // Subtle exterior corridor slab outside the glass doorway so peeking out feels real
    const corridorSlab = new THREE.Mesh(
      new THREE.BoxGeometry(plan.width + 8, 0.1, 4.2),
      new THREE.MeshStandardMaterial({ color: '#E4DEC9', roughness: 0.55 }),
    );
    corridorSlab.position.set(0, -0.06, plan.depth / 2 + 2.1);
    corridorSlab.receiveShadow = true;
    scene.add(corridorSlab);

    // Build architectural room shell, furniture, and exact `seatCount` chairs
    const builtRoom = buildRoom3D(plan, 'interior', { isCurrentRoom: true });
    scene.add(builtRoom.group);

    // Lighting rig (updated dynamically by daylight/evening toggle)
    const hemiLight = new THREE.HemisphereLight('#F7FAFF', '#C4B39D', 0.85);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight('#FFF6E6', 1.45);
    sunLight.position.set(6.5, 11.5, -7.5);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(isMobileGpu ? 512 : 1024, isMobileGpu ? 512 : 1024);
    sunLight.shadow.camera.near = 1;
    sunLight.shadow.camera.far = Math.max(36, roomSpan * 2.6);
    const shadowExtent = roomSpan * 0.85;
    sunLight.shadow.camera.left = -shadowExtent;
    sunLight.shadow.camera.right = shadowExtent;
    sunLight.shadow.camera.top = shadowExtent;
    sunLight.shadow.camera.bottom = -shadowExtent;
    sunLight.shadow.bias = -0.0005;
    scene.add(sunLight);

    const interiorWarmLight = new THREE.PointLight('#FFE7C2', 0.9, Math.max(18, roomSpan * 1.65), 1.4);
    interiorWarmLight.position.set(0, plan.height - 0.4, 0.2);
    scene.add(interiorWarmLight);

    const fillLight = new THREE.DirectionalLight('#D9E8F7', 0.4);
    fillLight.position.set(-5, 5, 6);
    scene.add(fillLight);

    const fogNear = Math.max(26, roomSpan * 2.1);
    const fogFar = Math.max(70, roomSpan * 5.0);

    const applyLighting = (mood: LightingMood) => {
      if (mood === 'evening') {
        scene.background = new THREE.Color('#1B2230');
        scene.fog = new THREE.Fog('#1B2230', fogNear, fogFar);
        hemiLight.intensity = 0.45;
        hemiLight.color.set('#7C96BF');
        sunLight.intensity = 0.45;
        sunLight.color.set('#9DB8E0');
        interiorWarmLight.intensity = 2.6;
        interiorWarmLight.color.set('#FFD49E');
        renderer.toneMappingExposure = 1.02;
      } else {
        scene.background = new THREE.Color(plan.isOutdoor ? '#CFE2F2' : '#E7E4DC');
        scene.fog = new THREE.Fog(plan.isOutdoor ? '#CFE2F2' : '#E7E4DC', fogNear, fogFar);
        hemiLight.intensity = 0.9;
        hemiLight.color.set('#F7FAFF');
        sunLight.intensity = 1.45;
        sunLight.color.set('#FFF6E6');
        interiorWarmLight.intensity = 0.85;
        interiorWarmLight.color.set('#FFF1D9');
        renderer.toneMappingExposure = 1.08;
      }
    };
    applyLighting(stateRef.current.lightingMood);

    // Seated 3D Humans container
    const humansGroup = new THREE.Group();
    scene.add(humansGroup);
    let humanRigs: HumanRigHandle[] = [];

    const rebuildHumans = () => {
      while (humansGroup.children.length > 0) {
        humansGroup.remove(humansGroup.children[0]!);
      }
      humanRigs = [];

      const { assignment: currAssign, cameraMode: currMode, selfMembershipId: selfId } =
        stateRef.current;

      for (const seat of plan.seats) {
        const person = currAssign.occupantBySeatId[seat.id];
        if (!person) continue;
        const isSelf = person.membershipId === selfId;
        const rig = buildRealisticHuman({
          person,
          seatKind: seat.kind,
          seatHeight: seat.seatHeight,
          seatId: seat.id,
          isSelf,
          hideHeadForFpv: isSelf && currMode === 'seat-pov',
        });
        rig.root.position.set(seat.x, 0, seat.z);
        rig.root.rotation.y = seat.rotationY;
        humansGroup.add(rig.root);
        humanRigs.push(rig);
      }

      // Render authorized full-room visitors (e.g. CEO, CTO, HR) standing neatly inside the room
      const standingList = currAssign.overflow;
      standingList.forEach((person, idx) => {
        const isSelf = person.membershipId === selfId;
        const rig = buildRealisticHuman({
          person,
          seatKind: 'standing',
          seatId: null,
          isSelf,
          hideHeadForFpv: false,
        });
        const halfW = Math.max(1.4, plan.width * 0.4);
        const halfD = Math.max(1.2, plan.depth * 0.4);
        let sx = 0;
        let sz = halfD;
        if (idx < 6) {
          const rowCount = Math.min(6, standingList.length);
          const span = Math.min(halfW * 1.7, (rowCount - 1) * 0.85);
          sx = rowCount === 1 ? 0 : -span / 2 + (idx / (rowCount - 1)) * span;
          sz = halfD - 0.18;
        } else {
          const sideIdx = idx - 6;
          const isLeft = sideIdx % 2 === 0;
          const slot = Math.floor(sideIdx / 2);
          sx = (isLeft ? -1 : 1) * (halfW - 0.15);
          sz = halfD - 0.85 - slot * 0.8;
        }
        rig.root.position.set(sx, 0, sz);
        rig.root.rotation.y = Math.atan2(-sx, -sz);
        humansGroup.add(rig.root);
        humanRigs.push(rig);
      });
    };
    rebuildHumans();

    // Camera transition state (smooth glide when switching Orbit <-> Seated POV or changing seats!)
    const desiredCamPos = new THREE.Vector3();
    const desiredTarget = new THREE.Vector3();
    let isTransitioning = false;

    // FPV head-turn offset when dragging in My Seat POV mode
    let fpvYawOffset = 0;
    let fpvPitchOffset = -0.06;
    let isDraggingFpv = false;
    let lastPointerX = 0;
    let lastPointerY = 0;

    const computeCameraForMode = (mode: RoomCameraMode) => {
      const { assignment: currAssign, selfMembershipId: selfId } = stateRef.current;
      if (mode === 'seat-pov') {
        const selfAnchor = currAssign.seatByMemberId[selfId];
        const selfSeat3D =
          (selfAnchor && plan.seats.find((s) => s.id === selfAnchor.id)) ?? plan.seats[0];

        if (selfSeat3D) {
          const eyeY = selfSeat3D.seatHeight + 0.78;
          // Eye sits naturally right at head position facing the seat's forward direction (+Z rotated by rotationY)
          const forwardX = Math.sin(selfSeat3D.rotationY);
          const forwardZ = Math.cos(selfSeat3D.rotationY);
          desiredCamPos.set(
            selfSeat3D.x + forwardX * 0.08,
            eyeY,
            selfSeat3D.z + forwardZ * 0.08,
          );
          const lookYaw = selfSeat3D.rotationY + fpvYawOffset;
          const lookDist = 3.2;
          desiredTarget.set(
            desiredCamPos.x + Math.sin(lookYaw) * lookDist,
            eyeY + Math.sin(fpvPitchOffset) * lookDist,
            desiredCamPos.z + Math.cos(lookYaw) * lookDist,
          );
          return;
        }
      }

      // Default warm architectural 3D Orbit view framing the full room & seated team
      // Uses a wider FOV + closer framing on portrait phones so seated 3D humans stay large & clear
      const span = Math.max(plan.width, plan.depth);
      const aspect = (container.clientWidth || 800) / Math.max(1, container.clientHeight || 560);
      const portraitPull = aspect < 1.0 ? Math.min(1.38, 1.02 / Math.max(0.6, aspect)) : 1;
      desiredCamPos.set(
        span * (aspect < 0.9 ? 0.42 : 0.56) * portraitPull,
        Math.max(4.0, span * 0.54 * portraitPull),
        span * (aspect < 0.9 ? 0.78 : 0.88) * portraitPull,
      );
      desiredTarget.set(0, 0.78, 0);
    };

    const resetCamera = (mode: RoomCameraMode) => {
      fpvYawOffset = 0;
      fpvPitchOffset = -0.05;
      computeCameraForMode(mode);
      isTransitioning = true;
      controls.enabled = mode === 'orbit';
    };

    // Initial snap without swoop on first mount
    computeCameraForMode(stateRef.current.cameraMode);
    camera.position.copy(desiredCamPos);
    controls.target.copy(desiredTarget);
    controls.update();

    sceneControlRef.current = {
      rebuildHumans,
      applyLighting,
      resetCamera,
    };

    // Raycasting for clicking/hovering empty chairs, seated humans, and the room door
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let hoveredSeatId: string | null = null;
    let pointerDownPos = { x: 0, y: 0 };

    const getPointerHit = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);

      const targets: THREE.Object3D[] = [
        ...builtRoom.seatHandles.map((s) => s.hitMesh),
        humansGroup,
      ];
      const hits = raycaster.intersectObjects(targets, true);
      for (const hit of hits) {
        let obj: THREE.Object3D | null = hit.object;
        while (obj) {
          if (obj.userData?.hitType === 'human' || obj.userData?.hitType === 'seat') {
            return { hit, data: obj.userData, rect };
          }
          obj = obj.parent;
        }
      }
      return null;
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
      if (stateRef.current.cameraMode === 'seat-pov') {
        isDraggingFpv = true;
        lastPointerX = e.clientX;
        lastPointerY = e.clientY;
      } else {
        isTransitioning = false;
      }
    };

    const updateHoverPill = (info: { label: string; x: number; y: number } | null) => {
      const pill = hoverPillRef.current;
      if (!pill) return;
      if (!info) {
        pill.style.opacity = '0';
        return;
      }
      if (hoverPillLabelRef.current) {
        hoverPillLabelRef.current.textContent = `Click to sit · ${info.label}`;
      }
      pill.style.opacity = '1';
      pill.style.transform = `translate3d(${info.x.toFixed(1)}px, ${Math.max(24, info.y - 22).toFixed(1)}px, 0) translate(-50%, -100%)`;
    };

    let moveRafId = 0;
    let pendingMovePos: { x: number; y: number } | null = null;

    const onPointerMove = (e: PointerEvent) => {
      if (isDraggingFpv && stateRef.current.cameraMode === 'seat-pov') {
        const dx = e.clientX - lastPointerX;
        const dy = e.clientY - lastPointerY;
        lastPointerX = e.clientX;
        lastPointerY = e.clientY;
        fpvYawOffset = THREE.MathUtils.clamp(fpvYawOffset - dx * 0.0045, -1.55, 1.55);
        fpvPitchOffset = THREE.MathUtils.clamp(fpvPitchOffset - dy * 0.0035, -0.55, 0.42);
        computeCameraForMode('seat-pov');
        return;
      }

      pendingMovePos = { x: e.clientX, y: e.clientY };
      if (moveRafId) return;
      moveRafId = requestAnimationFrame(() => {
        moveRafId = 0;
        if (!pendingMovePos) return;
        const { x, y } = pendingMovePos;
        const res = getPointerHit(x, y);
        if (res && res.data.hitType === 'seat') {
          const sid = res.data.seatId as string;
          const occupied = Boolean(stateRef.current.assignment.occupantBySeatId[sid]);
          if (!occupied) {
            hoveredSeatId = sid;
            renderer.domElement.style.cursor = 'pointer';
            updateHoverPill({
              label: res.data.seatLabel as string,
              x: x - res.rect.left,
              y: y - res.rect.top,
            });
            return;
          }
        }

        if (res && res.data.hitType === 'human') {
          hoveredSeatId = null;
          renderer.domElement.style.cursor = 'pointer';
          updateHoverPill(null);
          return;
        }

        hoveredSeatId = null;
        renderer.domElement.style.cursor =
          stateRef.current.cameraMode === 'seat-pov' ? 'grab' : 'default';
        updateHoverPill(null);
      });
    };

    const onPointerUp = (e: PointerEvent) => {
      isDraggingFpv = false;
      const moved = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (moved > 12) return; // was an orbit/look drag, not a tap/click

      const res = getPointerHit(e.clientX, e.clientY);
      if (!res) {
        setSelectedMemberId(null);
        return;
      }

      if (res.data.hitType === 'human') {
        const mid = res.data.membershipId as string;
        setSelectedMemberId((prev) => (prev === mid ? null : mid));
        return;
      }

      if (res.data.hitType === 'seat') {
        const sid = res.data.seatId as string;
        const occupant = stateRef.current.assignment.occupantBySeatId[sid];
        if (occupant) {
          setSelectedMemberId((prev) =>
            prev === occupant.membershipId ? null : occupant.membershipId,
          );
        } else {
          setSelectedMemberId(null);
          stateRef.current.onSelectSeat(sid);
        }
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    // ResizeObserver keeps 3D viewport razor-sharp at any panel width
    const resizeObserver = new ResizeObserver(() => {
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w <= 0 || h <= 0) return;
      viewW = w;
      viewH = h;
      const aspect = w / h;
      camera.fov = aspect < 0.9 ? 54 : 46;
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    // =========================================================================
    // 60FPS ANIMATION LOOP
    // =========================================================================
    const clock = new THREE.Clock();
    const projVec = new THREE.Vector3();
    let rafId = 0;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const elapsed = clock.getElapsedTime();
      const { occupants: currOccs, assignment: currAssign, cameraMode: currMode, selfMembershipId: selfId } =
        stateRef.current;

      const occById = new Map(currOccs.map((o) => [o.membershipId, o]));

      // Find an active speaker's world position so seated colleagues naturally glance toward them!
      let activeSpeakerPos: THREE.Vector3 | null = null;
      for (const rig of humanRigs) {
        const p = occById.get(rig.membershipId);
        if (p && p.isSpeaking && !p.isMuted) {
          activeSpeakerPos = new THREE.Vector3();
          rig.root.getWorldPosition(activeSpeakerPos);
          break;
        }
      }

      // Update living animations on every 3D human
      for (const rig of humanRigs) {
        const person = occById.get(rig.membershipId);
        const isSpeaking = Boolean(person && person.isSpeaking && !person.isMuted);
        animateHumanRig(rig, elapsed, {
          isSpeaking,
          status: person?.status ?? 'AVAILABLE',
          activeSpeakerWorldPos: activeSpeakerPos,
        });
      }

      // Highlight chair floor halos (hovered empty chair OR your current seat)
      const selfSeatId = currAssign.seatByMemberId[selfId]?.id ?? null;
      for (const sh of builtRoom.seatHandles as SeatVisualHandle[]) {
        const mat = sh.haloMesh.material as THREE.MeshBasicMaterial;
        const isHovered = sh.seat.id === hoveredSeatId;
        const isMySeat = sh.seat.id === selfSeatId;
        if (isHovered) {
          mat.color.set('#D97706');
          mat.opacity = 0.72 + Math.sin(elapsed * 5) * 0.14;
        } else if (isMySeat) {
          mat.color.set('#2F8F5B');
          mat.opacity = 0.42;
        } else {
          mat.opacity = 0.0;
        }
      }

      // Smooth camera motion
      if (currMode === 'seat-pov') {
        computeCameraForMode('seat-pov');
        camera.position.lerp(desiredCamPos, 0.12);
        controls.target.lerp(desiredTarget, 0.16);
        camera.lookAt(controls.target);
      } else {
        if (isTransitioning) {
          camera.position.lerp(desiredCamPos, 0.08);
          controls.target.lerp(desiredTarget, 0.08);
          if (
            camera.position.distanceTo(desiredCamPos) < 0.06 &&
            controls.target.distanceTo(desiredTarget) < 0.06
          ) {
            isTransitioning = false;
          }
        }
        controls.update();
      }

      renderer.render(scene, camera);

      // Project crisp HTML floating nameplates above every visible seated 3D human (cached dimensions — zero reflow!)
      for (const rig of humanRigs) {
        const el = labelRefs.current.get(rig.membershipId);
        if (!el) continue;

        if (currMode === 'seat-pov' && rig.membershipId === selfId) {
          el.style.opacity = '0';
          el.style.pointerEvents = 'none';
          continue;
        }

        projVec.set(
          rig.root.position.x,
          rig.nameAnchorLocalY,
          rig.root.position.z,
        );
        projVec.project(camera);

        if (projVec.z > 1 || projVec.z < -1) {
          el.style.opacity = '0';
          el.style.pointerEvents = 'none';
          continue;
        }

        const sx = (projVec.x * 0.5 + 0.5) * viewW;
        const sy = (-projVec.y * 0.5 + 0.5) * viewH;

        el.style.opacity = '1';
        el.style.pointerEvents = 'auto';
        el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
      }
    };

    animate();

    return () => {
      cancelAnimationFrame(rafId);
      if (moveRafId) cancelAnimationFrame(moveRafId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      window.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      envTex.dispose();
      pmrem.dispose();
      disposeMaterialBank();
      renderer.dispose();
      sceneControlRef.current = null;
    };
  }, [plan]);

  // Rebuild seated 3D humans whenever seating assignments, avatars, or POV mode change
  useEffect(() => {
    sceneControlRef.current?.rebuildHumans();
  }, [seatingKey]);

  // Update lighting mood immediately
  useEffect(() => {
    sceneControlRef.current?.applyLighting(lightingMood);
  }, [lightingMood]);

  // Smoothly transition camera when toggling 3D Room Orbit <-> My Seat POV or picking a new chair while in POV
  const selfSeatId = assignment.seatByMemberId[selfMembershipId]?.id ?? null;
  useEffect(() => {
    sceneControlRef.current?.resetCamera(cameraMode);
  }, [cameraMode, selfSeatId]);

  const selectedPerson = selectedMemberId
    ? occupants.find((o) => o.membershipId === selectedMemberId) ?? null
    : null;
  const selfSeat = assignment.seatByMemberId[selfMembershipId];
  const roomKnocks = incomingKnocks.filter((k) => k.roomId === room.id);

  if (webglError) {
    return (
      <div className="rounded-lg border border-paper-300 bg-white p-8 text-center text-xs text-ink-600">
        {webglError}
      </div>
    );
  }

  return (
    <div className="relative flex-1 min-h-[220px] w-full rounded-lg border-2 border-[#38332D] bg-[#22201D] overflow-hidden shadow-[0_18px_46px_rgba(26,25,23,0.18)] select-none">
      {/* Live WebGL 3D Canvas */}
      <div ref={containerRef} className="w-full h-full" />

      {/* Projected Crisp Floating Nameplates + Floating Reactions / Hand Raise Over Every Seated 3D Human */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden z-10">
        {occupants.map((person) => {
          const isSelf = person.membershipId === selfMembershipId;
          const isSpeaking = person.isSpeaking && !person.isMuted;
          const isStanding = !assignment.seatByMemberId[person.membershipId];
          const firstName = person.fullName.split(' ')[0] ?? person.fullName;
          const isHandRaised = Boolean(raisedHandsByMember[person.membershipId]);
          const activeReaction = activeReactionsByMember[person.membershipId];

          return (
            <div
              key={person.membershipId}
              ref={(el) => {
                if (el) labelRefs.current.set(person.membershipId, el);
                else labelRefs.current.delete(person.membershipId);
              }}
              style={{ opacity: 0, left: 0, top: 0 }}
              onClick={(e) => {
                e.stopPropagation();
                setSelectedMemberId((prev) =>
                  prev === person.membershipId ? null : person.membershipId,
                );
              }}
              className="absolute flex flex-col items-center gap-1"
            >
              {(activeReaction || isHandRaised) && (
                <div className="flex items-center gap-1 pointer-events-none">
                  {activeReaction && (
                    <span
                      key={activeReaction.id}
                      className="rounded-full bg-white/95 border border-black/10 px-2 py-0.5 text-sm shadow-dock animate-bounce leading-none"
                    >
                      {activeReaction.emoji}
                    </span>
                  )}
                  {isHandRaised && (
                    <span className="rounded-full bg-[#FDF5E8] border border-[#D6A665] px-1.5 py-0.5 text-xs font-semibold text-[#8A500B] shadow-dock leading-none">
                      ✋
                    </span>
                  )}
                </div>
              )}

              <div
                className={cn(
                  'cursor-pointer rounded-full border px-2 py-0.5 shadow-sm backdrop-blur-md transition-colors flex items-center gap-1.5',
                  isHandRaised
                    ? 'bg-[#FDF5E8]/95 border-[#D6A665] text-[#7A4B08]'
                    : isSelf
                      ? 'bg-ink-900/90 border-white/25 text-paper-50'
                      : isSpeaking
                        ? 'bg-[#193B29]/90 border-[#58C48B] text-[#E6F8EE]'
                        : 'bg-white/90 border-black/15 text-ink-900 hover:bg-white',
                )}
              >
                <span
                  className={cn(
                    'h-1.5 w-1.5 rounded-full shrink-0',
                    isSpeaking
                      ? 'bg-[#58C48B] animate-pulse'
                      : STATUS_META[person.status].dotClass,
                  )}
                />
                <span className="text-[10.5px] font-semibold leading-none whitespace-nowrap">
                  {firstName}
                  {isSelf ? ' (you)' : ''}
                </span>
                {isStanding && (
                  <span className="rounded bg-[#FDF5E8] border border-[#E8D0AC] px-1 py-0.5 font-mono text-[8.5px] font-semibold uppercase tracking-[0.04em] text-[#8A500B] leading-none">
                    Standing
                  </span>
                )}
                {(person.isMuted || person.isDeafened) && (
                  <span className="text-[#E06C65]">
                    {person.isDeafened ? (
                      <VolumeX className="h-2.5 w-2.5" />
                    ) : (
                      <MicOff className="h-2.5 w-2.5" />
                    )}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Empty Seat Hover Pill (imperatively positioned via ref — zero React re-renders on mousemove) */}
      <div
        ref={hoverPillRef}
        style={{ opacity: 0, left: 0, top: 0 }}
        className="pointer-events-none absolute z-20 rounded-md bg-ink-900/90 px-2.5 py-1 text-[10.5px] font-medium text-paper-50 shadow-dock flex items-center gap-1.5 whitespace-nowrap transition-opacity duration-75"
      >
        <Armchair className="h-3 w-3 text-[#F5B95B]" />
        <span ref={hoverPillLabelRef}>Click to sit</span>
      </div>

      {/* Top-Left Floating Camera Mode & Lighting HUD */}
      <div className="absolute top-2.5 left-2.5 sm:top-3 sm:left-3 z-20 flex flex-wrap items-center gap-1.5 max-w-[calc(100%-6.5rem)]">
        <div className="inline-flex items-center gap-0.5 rounded-md border border-white/15 bg-ink-900/85 p-0.5 backdrop-blur-md shadow-dock">
          <button
            type="button"
            onClick={() => setCameraMode('orbit')}
            className={cn(
              'inline-flex items-center gap-1 rounded px-2 sm:px-2.5 py-1 text-[11px] font-medium whitespace-nowrap transition-colors',
              cameraMode === 'orbit'
                ? 'bg-white text-ink-900 shadow-sm'
                : 'text-paper-200 hover:text-white',
            )}
          >
            <Orbit className="h-3 w-3" />
            <span className="hidden xs:inline sm:inline">3D Room</span>
          </button>
          <button
            type="button"
            onClick={() => setCameraMode('seat-pov')}
            className={cn(
              'inline-flex items-center gap-1 rounded px-2 sm:px-2.5 py-1 text-[11px] font-medium whitespace-nowrap transition-colors',
              cameraMode === 'seat-pov'
                ? 'bg-white text-ink-900 shadow-sm'
                : 'text-paper-200 hover:text-white',
            )}
          >
            <Eye className="h-3 w-3" />
            <span className="sm:hidden">POV</span>
            <span className="hidden sm:inline">My Seat POV</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => setLightingMood((m) => (m === 'daylight' ? 'evening' : 'daylight'))}
          title="Switch Daylight / Evening Office Lighting"
          className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-ink-900/85 px-2.5 py-1.5 text-[11px] font-medium text-paper-100 backdrop-blur-md hover:bg-ink-900 whitespace-nowrap"
        >
          {lightingMood === 'daylight' ? (
            <>
              <Sun className="h-3 w-3 text-[#F6C86E]" />
              <span className="hidden sm:inline">Daylight</span>
            </>
          ) : (
            <>
              <Moon className="h-3 w-3 text-[#9BC4FF]" />
              <span className="hidden sm:inline">Evening</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={() => sceneControlRef.current?.resetCamera(cameraMode)}
          title="Reset camera angle"
          className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-ink-900/85 px-2 py-1.5 text-[11px] text-paper-200 backdrop-blur-md hover:bg-ink-900 hover:text-white"
        >
          <RotateCcw className="h-3 w-3" />
        </button>
      </div>

      {/* Top-Right Seat Occupancy Badge */}
      <div className="pointer-events-none absolute top-2.5 right-2.5 sm:top-3 sm:right-3 z-20 flex items-center gap-1 rounded-md border border-white/15 bg-ink-900/85 px-2 sm:px-2.5 py-1 font-mono text-[10px] text-paper-100 backdrop-blur-md whitespace-nowrap">
        <Armchair className="h-3 w-3 text-[#7ED4A3]" />
        <span>
          {occupants.length}/{plan.seatCount}
          <span className="hidden sm:inline"> SEATS</span>
        </span>
      </div>

      {/* Bottom Interactive Hint Strip + Quick Reactions & Hand Raise Bar */}
      <div className="pointer-events-none absolute bottom-2.5 left-2.5 right-2.5 sm:bottom-3 sm:left-3 sm:right-3 z-20 flex flex-wrap items-center justify-between gap-2">
        <span className="rounded-md border border-white/15 bg-ink-900/85 px-2.5 py-1 font-mono text-[10px] text-paper-100 backdrop-blur-md">
          {selfSeat ? `SEATED AT: ${selfSeat.label.toUpperCase()}` : 'TAP ANY EMPTY CHAIR TO SIT'}
        </span>

        {onSendReaction && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="pointer-events-auto inline-flex items-center gap-1 rounded-full border border-white/15 bg-ink-900/85 px-2 py-1 backdrop-blur-md shadow-dock"
          >
            <button
              type="button"
              onClick={() => onSendReaction('✋', !raisedHandsByMember[selfMembershipId])}
              title={raisedHandsByMember[selfMembershipId] ? 'Lower hand' : 'Raise hand'}
              className={cn(
                'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium transition-colors',
                raisedHandsByMember[selfMembershipId]
                  ? 'bg-[#E3A64B] text-ink-900 font-semibold'
                  : 'text-paper-100 hover:bg-white/15',
              )}
            >
              <span>✋</span>
              <span className="hidden sm:inline">
                {raisedHandsByMember[selfMembershipId] ? 'Lower' : 'Raise'}
              </span>
            </button>
            <span className="h-3.5 w-px bg-white/15" />
            {(['👍', '👏', '🔥', '🎉', '❤️'] as const).map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => onSendReaction(emoji)}
                title={`React ${emoji}`}
                className="h-6 w-6 rounded-full hover:bg-white/15 active:scale-125 transition-transform flex items-center justify-center text-xs"
              >
                {emoji}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Selected Coworker Detail & Individual Audio Volume Popover */}
      {selectedPerson && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute bottom-14 right-3 left-3 sm:left-auto z-30 sm:w-64 max-w-[calc(100%-1.5rem)] rounded-lg border border-paper-300 bg-white/95 p-3 shadow-dock backdrop-blur-md"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <Avatar
                name={selectedPerson.fullName}
                avatarUrl={selectedPerson.avatarUrl}
                seed={selectedPerson.membershipId}
                size="sm"
                status={selectedPerson.status}
                isSpeaking={selectedPerson.isSpeaking && !selectedPerson.isMuted}
              />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-ink-900 truncate">
                  {selectedPerson.fullName}
                </p>
                <p className="text-[10.5px] text-ink-500 truncate">{selectedPerson.jobTitle}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSelectedMemberId(null)}
              className="rounded p-0.5 text-ink-400 hover:bg-paper-200 hover:text-ink-900"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mt-2.5 flex items-center justify-between text-[10px] font-mono text-ink-500 border-t border-paper-200 pt-2">
            <span>{STATUS_META[selectedPerson.status].label}</span>
            <span>
              {assignment.seatByMemberId[selectedPerson.membershipId]?.label ?? 'In room'}
            </span>
          </div>

          {selectedPerson.membershipId !== selfMembershipId && (
            <div className="mt-2.5 pt-2 border-t border-paper-200">
              <div className="flex items-center justify-between text-[10px] font-mono text-ink-500 mb-1">
                <span className="inline-flex items-center gap-1">
                  <Volume2 className="h-3 w-3" /> Voice Level
                </span>
                <span>{Math.round((participantVolumes[selectedPerson.membershipId] ?? 1) * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1.5}
                step={0.05}
                value={participantVolumes[selectedPerson.membershipId] ?? 1}
                onChange={(e) =>
                  onVolumeChange(selectedPerson.membershipId, Number(e.target.value))
                }
                className="w-full h-1.5 accent-ink-900 cursor-pointer"
              />
            </div>
          )}
        </div>
      )}

      {/* Knock Visitor Waiting at the 3D Room Door */}
      {roomKnocks.length > 0 && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute bottom-14 left-1/2 -translate-x-1/2 z-30 w-[310px] max-w-[92%] rounded-lg border-2 border-[#B4690E] bg-[#FFFDF8]/95 p-3 shadow-dock backdrop-blur-md"
        >
          <div className="flex items-center gap-2 text-[10px] font-mono uppercase tracking-[0.06em] text-studio-amber">
            <BellRing className="h-3.5 w-3.5" />
            <span>Knocking at {room.name} door</span>
          </div>
          <div className="mt-2 flex items-center gap-2.5">
            <Avatar
              name={roomKnocks[0]!.knockerName}
              avatarUrl={roomKnocks[0]!.knockerAvatarUrl}
              seed={roomKnocks[0]!.knockerMembershipId}
              size="sm"
            />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-ink-900 truncate">
                {roomKnocks[0]!.knockerName}
              </p>
              <p className="text-[11px] text-ink-500 truncate">
                {roomKnocks[0]!.note || `${roomKnocks[0]!.knockerRoleName} is at the door`}
              </p>
            </div>
          </div>
          <div className="mt-2.5 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() =>
                onRespondKnock(roomKnocks[0]!.knockId, roomKnocks[0]!.roomId, 'REJECT')
              }
              className="inline-flex items-center justify-center gap-1 rounded border border-paper-300 bg-paper-50 py-1 text-xs font-medium text-ink-700 hover:bg-paper-200"
            >
              <X className="h-3 w-3" /> Decline
            </button>
            <button
              type="button"
              onClick={() =>
                onRespondKnock(roomKnocks[0]!.knockId, roomKnocks[0]!.roomId, 'ACCEPT')
              }
              className="inline-flex items-center justify-center gap-1 rounded bg-ink-900 py-1 text-xs font-medium text-paper-50 hover:bg-ink-700"
            >
              <Check className="h-3 w-3" /> Open door
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
