import * as THREE from 'three';
import type {
  HumanAvatarConfig,
  HumanFacialHair,
  HumanHairStyle,
  HumanOutfitStyle,
  HumanPresentation,
  PresenceStateDTO,
} from '@vo/shared';
import type { SeatKind } from '@/components/office/roomGeometry';
import { getFabricMaterial, getFaceTexture, getHairMaterial, getMaterialBank } from './materials';

export const SKIN_TONE_PRESETS: Array<{ label: string; hex: string }> = [
  { label: 'Porcelain', hex: '#F2D2BD' },
  { label: 'Warm Fair', hex: '#E6BC9A' },
  { label: 'Golden Wheat', hex: '#D8A379' },
  { label: 'Warm Olive', hex: '#C68D63' },
  { label: 'Caramel', hex: '#A86F48' },
  { label: 'Rich Chestnut', hex: '#7D4B30' },
  { label: 'Deep Espresso', hex: '#583422' },
];

export const HAIR_COLOR_PRESETS: Array<{ label: string; hex: string }> = [
  { label: 'Jet Black', hex: '#1E1A18' },
  { label: 'Dark Espresso', hex: '#33241B' },
  { label: 'Chestnut Brown', hex: '#5A3A26' },
  { label: 'Warm Auburn', hex: '#7A4228' },
  { label: 'Honey Blonde', hex: '#B98D52' },
  { label: 'Silver Slate', hex: '#8A8D93' },
];

export const OUTFIT_COLOR_PRESETS: Array<{ label: string; hex: string }> = [
  { label: 'Executive Navy', hex: '#243A52' },
  { label: 'Charcoal Slate', hex: '#353A42' },
  { label: 'Forest Sage', hex: '#345746' },
  { label: 'Warm Terracotta', hex: '#8A4E3C' },
  { label: 'Burgundy Plum', hex: '#5D3448' },
  { label: 'Steel Blue', hex: '#3C5E7B' },
  { label: 'Oatmeal Sand', hex: '#9D8E7A' },
  { label: 'Classic Ivory', hex: '#DCD8CE' },
];

export const HAIR_STYLE_OPTIONS: Array<{ value: HumanHairStyle; label: string }> = [
  { value: 'side-part', label: 'Side Part' },
  { value: 'fade', label: 'Modern Fade' },
  { value: 'layered', label: 'Layered Shoulder' },
  { value: 'bob', label: 'Sleek Bob' },
  { value: 'bun', label: 'Classic Bun' },
  { value: 'ponytail', label: 'Ponytail' },
  { value: 'curls', label: 'Textured Curls' },
  { value: 'long', label: 'Long Flowing' },
];

export const OUTFIT_STYLE_OPTIONS: Array<{ value: HumanOutfitStyle; label: string }> = [
  { value: 'blazer', label: 'Tailored Blazer' },
  { value: 'shirt', label: 'Dress Shirt' },
  { value: 'sweater', label: 'Knit Sweater' },
  { value: 'smart-casual', label: 'Smart Jacket' },
  { value: 'polo', label: 'Office Polo' },
];

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const FEMININE_NAME_HINTS = new Set([
  'maya',
  'elena',
  'sana',
  'nadia',
  'chloe',
  'priya',
  'ananya',
  'aisha',
  'sarah',
  'emily',
  'sophia',
  'olivia',
  'meera',
  'kavya',
  'zara',
  'nina',
  'claire',
  'hannah',
  'rachel',
  'aria',
  'diya',
  'pooja',
  'neha',
  'shreya',
  'fatima',
  'maria',
  'julia',
]);

const MASCULINE_NAME_HINTS = new Set([
  'rohan',
  'marcus',
  'vikram',
  'lucas',
  'arjun',
  'rahul',
  'amit',
  'jasir',
  'daniel',
  'david',
  'alex',
  'james',
  'michael',
  'ryan',
  'kabir',
  'aditya',
  'siddharth',
  'omar',
  'liam',
  'noah',
  'ethan',
  'raj',
  'dev',
  'sam',
]);

/**
 * Resolves a realistic, diverse office employee 3D appearance.
 * Honors explicit user-saved `avatarConfig` when present, otherwise generates a natural,
 * consistent executive/engineering/design look deterministically from identity.
 */
export function resolveHumanAvatarConfig(
  person: Pick<PresenceStateDTO, 'membershipId' | 'fullName' | 'roleName' | 'jobTitle' | 'avatarConfig'>,
): HumanAvatarConfig {
  if (person.avatarConfig) {
    return person.avatarConfig;
  }

  const h = hashSeed(`${person.membershipId}:${person.fullName}`);
  const firstName = (person.fullName.trim().split(/\s+/)[0] ?? '').toLowerCase();

  let presentation: HumanPresentation;
  if (FEMININE_NAME_HINTS.has(firstName)) {
    presentation = 'feminine';
  } else if (MASCULINE_NAME_HINTS.has(firstName)) {
    presentation = 'masculine';
  } else {
    presentation = h % 2 === 0 ? 'masculine' : 'feminine';
  }

  const skinTone = SKIN_TONE_PRESETS[h % SKIN_TONE_PRESETS.length]!.hex;
  const hairColor = HAIR_COLOR_PRESETS[(h >>> 4) % 4]!.hex;

  const femHairs: HumanHairStyle[] = ['layered', 'bob', 'bun', 'ponytail', 'long', 'curls'];
  const mascHairs: HumanHairStyle[] = ['side-part', 'fade', 'curls', 'side-part', 'fade'];
  const hairStyle =
    presentation === 'feminine'
      ? femHairs[(h >>> 7) % femHairs.length]!
      : mascHairs[(h >>> 7) % mascHairs.length]!;

  const roleLower = `${person.roleName} ${person.jobTitle}`.toLowerCase();
  let outfitStyle: HumanOutfitStyle;
  if (
    roleLower.includes('ceo') ||
    roleLower.includes('cto') ||
    roleLower.includes('founder') ||
    roleLower.includes('director') ||
    roleLower.includes('head')
  ) {
    outfitStyle = 'blazer';
  } else if (roleLower.includes('design')) {
    outfitStyle = (h >>> 10) % 2 === 0 ? 'sweater' : 'smart-casual';
  } else if (roleLower.includes('hr') || roleLower.includes('marketing')) {
    outfitStyle = (h >>> 10) % 2 === 0 ? 'blazer' : 'shirt';
  } else {
    const devOutfits: HumanOutfitStyle[] = ['shirt', 'sweater', 'smart-casual', 'polo'];
    outfitStyle = devOutfits[(h >>> 10) % devOutfits.length]!;
  }

  const outfitColor = OUTFIT_COLOR_PRESETS[(h >>> 13) % OUTFIT_COLOR_PRESETS.length]!.hex;
  const glasses = ((h >>> 17) % 4) === 0;
  const facialHair: HumanFacialHair =
    presentation === 'masculine'
      ? (['none', 'stubble', 'beard', 'none'] as HumanFacialHair[])[(h >>> 19) % 4]!
      : 'none';

  return {
    presentation,
    skinTone,
    hairStyle,
    hairColor,
    outfitStyle,
    outfitColor,
    glasses,
    facialHair,
  };
}

let cachedHeadGeo: THREE.BufferGeometry | null = null;
function getSculptedHeadGeometry(): THREE.BufferGeometry {
  if (cachedHeadGeo) return cachedHeadGeo;
  const geo = new THREE.SphereGeometry(0.104, 32, 24);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i += 1) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    // Anatomical cranium & tapered jawline silhouette
    y *= 1.15; // realistic vertical oval head
    x *= 0.91; // slightly narrower temples
    if (y < -0.015) {
      const t = Math.min(1, (-y - 0.015) / 0.105);
      // Taper lower jaw toward chin
      x *= 1 - t * 0.27;
      if (z > 0) {
        // Gentle chin forward contour
        z *= 1 - t * 0.08;
      } else {
        // Tuck back of skull neatly above neck
        z *= 1 - t * 0.24;
      }
    }
    // Slight brow flatness in front
    if (z > 0.06 && y > 0.015 && y < 0.065) {
      z *= 0.96;
    }

    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  cachedHeadGeo = geo;
  return geo;
}

function createTorsoGeometry(presentation: HumanPresentation): THREE.LatheGeometry {
  const isFem = presentation === 'feminine';
  const shoulderW = isFem ? 0.165 : 0.195;
  const chestW = isFem ? 0.15 : 0.175;
  const waistW = isFem ? 0.118 : 0.145;
  const hipW = isFem ? 0.152 : 0.154;

  const pts = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(hipW, 0.02),
    new THREE.Vector2(waistW, 0.14),
    new THREE.Vector2(chestW, 0.31),
    new THREE.Vector2(shoulderW, 0.43),
    new THREE.Vector2(shoulderW * 0.72, 0.475),
    new THREE.Vector2(0.065, 0.49),
    new THREE.Vector2(0.056, 0.495),
  ];
  const geo = new THREE.LatheGeometry(pts, 24);
  // Flatten Z slightly so chest has realistic human front-to-back depth
  geo.scale(1.08, 1.0, 0.68);
  geo.computeVertexNormals();
  return geo;
}

function buildHairMesh(style: HumanHairStyle, hairMat: THREE.Material): THREE.Group {
  const group = new THREE.Group();

  // Base hair skullcap covering top & back of cranium cleanly without clipping forehead
  const cap = new THREE.Mesh(
    new THREE.SphereGeometry(0.111, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.63),
    hairMat,
  );
  cap.scale.set(0.94, 1.13, 1.01);
  cap.position.set(0, 0.012, -0.008);
  cap.rotation.x = -0.22;
  cap.castShadow = true;
  group.add(cap);

  if (style === 'side-part') {
    // Executive side-swept top volume + tapered back
    const sweep = new THREE.Mesh(new THREE.SphereGeometry(0.092, 18, 14), hairMat);
    sweep.scale.set(1.02, 0.46, 1.15);
    sweep.position.set(-0.015, 0.095, 0.006);
    sweep.rotation.z = 0.16;
    sweep.castShadow = true;
    group.add(sweep);

    const sideCrest = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, 0.08, 8, 12), hairMat);
    sideCrest.position.set(0.045, 0.088, 0.032);
    sideCrest.rotation.set(0.35, 0.25, 1.28);
    group.add(sideCrest);
  } else if (style === 'fade') {
    const topCrop = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.092, 0.045, 18), hairMat);
    topCrop.scale.set(0.95, 1, 1.08);
    topCrop.position.set(0, 0.105, -0.004);
    topCrop.castShadow = true;
    group.add(topCrop);
  } else if (style === 'bob') {
    // Sleek architectural chin-length curved bob
    for (const side of [-1, 1]) {
      const panel = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.12, 8, 14), hairMat);
      panel.position.set(side * 0.088, -0.012, -0.004);
      panel.rotation.z = side * -0.08;
      panel.castShadow = true;
      group.add(panel);
    }
    const backCurtain = new THREE.Mesh(
      new THREE.CylinderGeometry(0.104, 0.112, 0.175, 20, 1, false, Math.PI * 0.65, Math.PI * 0.7),
      hairMat,
    );
    backCurtain.position.set(0, -0.02, -0.012);
    backCurtain.castShadow = true;
    group.add(backCurtain);
  } else if (style === 'layered' || style === 'long') {
    const len = style === 'long' ? 0.24 : 0.16;
    const yDrop = style === 'long' ? -0.075 : -0.035;
    for (const side of [-1, 1]) {
      const tress = new THREE.Mesh(new THREE.CapsuleGeometry(0.038, len, 8, 14), hairMat);
      tress.position.set(side * 0.092, yDrop, -0.014);
      tress.rotation.z = side * -0.1;
      tress.castShadow = true;
      group.add(tress);
    }
    const backCascade = new THREE.Mesh(new THREE.CapsuleGeometry(0.088, len + 0.02, 10, 16), hairMat);
    backCascade.scale.set(1.12, 1, 0.52);
    backCascade.position.set(0, yDrop - 0.01, -0.078);
    backCascade.rotation.x = 0.08;
    backCascade.castShadow = true;
    group.add(backCascade);
  } else if (style === 'bun') {
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.056, 18, 14), hairMat);
    bun.position.set(0, 0.095, -0.095);
    bun.scale.set(1.05, 0.92, 0.95);
    bun.castShadow = true;
    group.add(bun);
  } else if (style === 'ponytail') {
    const tie = new THREE.Mesh(
      new THREE.TorusGeometry(0.026, 0.006, 8, 16),
      getMaterialBank().darkSteel,
    );
    tie.position.set(0, 0.04, -0.108);
    group.add(tie);

    const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.16, 8, 14), hairMat);
    tail.position.set(0, -0.045, -0.132);
    tail.rotation.x = 0.24;
    tail.castShadow = true;
    group.add(tail);
  } else if (style === 'curls') {
    // Organic textured curly crown
    const curlCoords: Array<[number, number, number, number]> = [
      [0, 0.115, 0.01, 0.042],
      [-0.055, 0.102, 0.015, 0.038],
      [0.055, 0.102, 0.015, 0.038],
      [-0.082, 0.068, -0.01, 0.036],
      [0.082, 0.068, -0.01, 0.036],
      [-0.045, 0.095, -0.055, 0.042],
      [0.045, 0.095, -0.055, 0.042],
      [0, 0.072, -0.088, 0.044],
      [-0.072, 0.02, -0.065, 0.036],
      [0.072, 0.02, -0.065, 0.036],
    ];
    for (const [cx, cy, cz, r] of curlCoords) {
      const c = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), hairMat);
      c.position.set(cx, cy, cz);
      c.castShadow = true;
      group.add(c);
    }
  }

  return group;
}

function buildEyeglasses(): THREE.Group {
  const g = new THREE.Group();
  const frameMat = getMaterialBank().darkSteel;
  const lensMat = new THREE.MeshPhysicalMaterial({
    color: '#EEF6FA',
    transparent: true,
    opacity: 0.28,
    roughness: 0.05,
    reflectivity: 0.9,
  });

  for (const side of [-1, 1]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.021, 0.0024, 8, 20), frameMat);
    rim.position.set(side * 0.031, 0.012, 0.098);
    g.add(rim);

    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.0195, 16), lensMat);
    lens.position.set(side * 0.031, 0.012, 0.0975);
    g.add(lens);

    // Temple arm going back over ear
    const temple = new THREE.Mesh(new THREE.BoxGeometry(0.0028, 0.0032, 0.105), frameMat);
    temple.position.set(side * 0.052, 0.013, 0.046);
    g.add(temple);
  }

  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.0026, 0.0026), frameMat);
  bridge.position.set(0, 0.015, 0.1);
  g.add(bridge);

  return g;
}

export interface HumanRigHandle {
  root: THREE.Group;
  membershipId: string;
  seatId: string | null;
  seatKind: SeatKind | 'standing';
  headPivot: THREE.Group;
  torsoPivot: THREE.Group;
  leftShoulder: THREE.Group;
  rightShoulder: THREE.Group;
  leftElbow: THREE.Group;
  rightElbow: THREE.Group;
  leftLid: THREE.Mesh;
  rightLid: THREE.Mesh;
  speakingMouth: THREE.Mesh;
  voiceRing: THREE.Mesh;
  voiceRingOuter: THREE.Mesh;
  nameAnchorLocalY: number;
  phaseOffset: number;
  baseLeftElbowX: number;
  baseRightElbowX: number;
  baseLeftShoulderX: number;
  baseRightShoulderX: number;
}

export interface BuildHumanOptions {
  person: PresenceStateDTO;
  seatKind: SeatKind | 'standing';
  seatHeight?: number;
  seatId?: string | null;
  isSelf?: boolean;
  /** Hide head & upper shoulders if rendering user's own body in Seated First-Person POV */
  hideHeadForFpv?: boolean;
}

/**
 * Builds an anatomically proportioned, richly detailed 3D office employee character
 * seated naturally on an office chair (or standing in the corridor), facing +Z.
 */
export function buildRealisticHuman(options: BuildHumanOptions): HumanRigHandle {
  const {
    person,
    seatKind,
    seatHeight = 0.46,
    seatId = null,
    isSelf = false,
    hideHeadForFpv = false,
  } = options;

  const bank = getMaterialBank();
  const cfg = resolveHumanAvatarConfig(person);
  const seed = hashSeed(person.membershipId);
  const eyeColors = ['#4B3221', '#2F463B', '#3E4F69', '#5A3F29', '#2A221D'];
  const eyeColor = eyeColors[seed % eyeColors.length]!;

  const skinMat = new THREE.MeshStandardMaterial({
    color: cfg.skinTone,
    roughness: 0.62,
    metalness: 0.02,
  });

  const faceMat = new THREE.MeshStandardMaterial({
    map: getFaceTexture({
      skinTone: cfg.skinTone,
      hairColor: cfg.hairColor,
      eyeColor,
      facialHair: cfg.facialHair,
      presentation: cfg.presentation,
    }),
    roughness: 0.56,
    metalness: 0.02,
  });

  const hairMat = getHairMaterial(cfg.hairColor);
  const outfitMat = getFabricMaterial(cfg.outfitColor);
  const innerShirtMat = getFabricMaterial(
    cfg.outfitColor.toLowerCase() === '#dcd8ce' ? '#2F4054' : '#F3F1EC',
  );
  const pantsPalette = ['#232830', '#2E333B', '#3A3530', '#1E2A38'];
  const pantsMat = getFabricMaterial(pantsPalette[(seed >>> 3) % pantsPalette.length]!);
  const shoeMat = bank.leatherDark;

  const root = new THREE.Group();
  root.userData = {
    hitType: 'human',
    membershipId: person.membershipId,
    seatId,
  };

  const isStanding = seatKind === 'standing';
  const isFem = cfg.presentation === 'feminine';
  const shoulderHalfW = isFem ? 0.175 : 0.205;

  // =========================================================================
  // 1. LOWER BODY (SEATED ON CHAIR WITH KNEES AT 90° OR STANDING IN CORRIDOR)
  // =========================================================================
  const pelvisY = isStanding ? 0.9 : seatHeight + 0.07;

  const pelvis = new THREE.Mesh(new THREE.SphereGeometry(0.145, 20, 14), pantsMat);
  pelvis.scale.set(isFem ? 1.06 : 1.02, 0.72, 0.88);
  pelvis.position.set(0, pelvisY, isStanding ? 0 : -0.02);
  pelvis.castShadow = true;
  root.add(pelvis);

  if (isStanding) {
    for (const side of [-1, 1]) {
      const legX = side * 0.088;
      // Thigh
      const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.058, 0.42, 16), pantsMat);
      thigh.position.set(legX, 0.68, 0);
      thigh.castShadow = true;
      root.add(thigh);

      // Calf
      const calf = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.044, 0.41, 16), pantsMat);
      calf.position.set(legX, 0.27, 0);
      calf.castShadow = true;
      root.add(calf);

      // Sculpted Shoe
      const shoe = createDressShoe(shoeMat);
      shoe.position.set(legX, 0.0, 0.03);
      root.add(shoe);
    }
  } else {
    // Seated thighs extending forward +Z over chair cushion, knees bending down cleanly to floor!
    const kneeZ = 0.36;
    const kneeY = seatHeight + 0.065;
    const shinLen = Math.max(0.28, kneeY - 0.065);

    for (const side of [-1, 1]) {
      const hipX = side * 0.092;
      const kneeX = side * 0.105;

      // Thigh (horizontal forward from hip to knee)
      const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.082, 0.4, 16), pantsMat);
      thigh.position.set((hipX + kneeX) / 2, kneeY, 0.16);
      thigh.rotation.x = Math.PI / 2;
      thigh.rotation.z = side * -0.04;
      thigh.castShadow = true;
      root.add(thigh);

      // Smooth Knee Joint
      const knee = new THREE.Mesh(new THREE.SphereGeometry(0.066, 14, 12), pantsMat);
      knee.position.set(kneeX, kneeY, kneeZ);
      knee.castShadow = true;
      root.add(knee);

      // Lower Leg / Calf descending to ankle
      const calf = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.046, shinLen, 16), pantsMat);
      calf.position.set(kneeX, kneeY - shinLen / 2, kneeZ + 0.015);
      calf.rotation.x = -0.05;
      calf.castShadow = true;
      root.add(calf);

      // Realistic Dress Shoe / Loafer planted flat on floor (or footrest for bar stool)
      const shoe = createDressShoe(shoeMat);
      const footY = Math.max(0, kneeY - shinLen - 0.065);
      shoe.position.set(kneeX, footY, kneeZ + 0.055);
      root.add(shoe);
    }
  }

  // =========================================================================
  // 2. UPPER TORSO (TAILORED OFFICE ATTIRE + BREATHING PIVOT)
  // =========================================================================
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, pelvisY + 0.04, isStanding ? 0 : -0.035);
  // Subtle natural seated lean forward slightly when at a work desk
  torsoPivot.rotation.x = seatKind === 'desk' || seatKind === 'executive' ? 0.05 : -0.03;
  root.add(torsoPivot);

  const torsoGeo = createTorsoGeometry(cfg.presentation);
  const torsoMesh = new THREE.Mesh(torsoGeo, outfitMat);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  torsoPivot.add(torsoMesh);

  // Subtle clothing details by outfit style (collars, blazer lapels, inner shirt V, tie)
  if (cfg.outfitStyle === 'blazer' || cfg.outfitStyle === 'smart-casual') {
    // Crisp inner shirt V-insert on upper chest
    const innerV = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.2, 12), innerShirtMat);
    innerV.rotation.x = Math.PI;
    innerV.scale.set(1.0, 1.0, 0.36);
    innerV.position.set(0, 0.37, 0.095);
    torsoPivot.add(innerV);

    // Sculpted blazer lapels
    for (const side of [-1, 1]) {
      const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.19, 0.014), outfitMat);
      lapel.position.set(side * 0.048, 0.375, 0.106);
      lapel.rotation.z = side * -0.26;
      lapel.rotation.y = side * 0.18;
      torsoPivot.add(lapel);
    }

    // Optional formal silk tie for executive blazers
    if (cfg.outfitStyle === 'blazer' && !isFem) {
      const tieMat = getFabricMaterial('#6D2F36');
      const tie = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.18, 0.012), tieMat);
      tie.position.set(0, 0.34, 0.112);
      torsoPivot.add(tie);
    }
  } else if (cfg.outfitStyle === 'shirt' || cfg.outfitStyle === 'polo') {
    // Crisp folded collar around neck
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.066, 0.014, 10, 20), outfitMat);
    collar.rotation.x = Math.PI / 2 + 0.12;
    collar.position.set(0, 0.482, 0.008);
    torsoPivot.add(collar);
  } else if (cfg.outfitStyle === 'sweater') {
    // Collared shirt peeking cleanly above crewneck sweater
    const crewRim = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.014, 10, 20), innerShirtMat);
    crewRim.rotation.x = Math.PI / 2;
    crewRim.position.set(0, 0.488, 0.004);
    torsoPivot.add(crewRim);
  }

  // =========================================================================
  // 3. ARTICULATED ARMS, FOREARMS & HANDS (CONTEXTUAL POSTURE!)
  // =========================================================================
  const sleeveMat = outfitMat;
  const upperArmLen = 0.255;
  const forearmLen = 0.24;

  const buildArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * shoulderHalfW, 0.425, 0.005);
    torsoPivot.add(shoulder);

    // Deltoid shoulder cap
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.052, 14, 12), sleeveMat);
    cap.castShadow = true;
    shoulder.add(cap);

    // Tapered Upper Arm Sleeve
    const upper = new THREE.Mesh(
      new THREE.CylinderGeometry(0.047, 0.039, upperArmLen, 14),
      sleeveMat,
    );
    upper.position.set(0, -upperArmLen / 2, 0);
    upper.castShadow = true;
    shoulder.add(upper);

    // Elbow Pivot
    const elbow = new THREE.Group();
    elbow.position.set(0, -upperArmLen, 0);
    shoulder.add(elbow);

    const elbowJoint = new THREE.Mesh(new THREE.SphereGeometry(0.038, 12, 10), sleeveMat);
    elbow.add(elbowJoint);

    // Forearm (short-sleeve polo shows skin forearm; long sleeves show cuff!)
    const forearmMat = cfg.outfitStyle === 'polo' ? skinMat : sleeveMat;
    const forearm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.037, 0.029, forearmLen, 14),
      forearmMat,
    );
    forearm.position.set(0, -forearmLen / 2, 0);
    forearm.castShadow = true;
    elbow.add(forearm);

    if (cfg.outfitStyle !== 'polo') {
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.031, 0.022, 12), innerShirtMat);
      cuff.position.set(0, -forearmLen + 0.015, 0);
      elbow.add(cuff);
    }

    // Sculpted Hand (palm + fingers + thumb)
    const hand = new THREE.Group();
    hand.position.set(0, -forearmLen - 0.015, 0.008);
    elbow.add(hand);

    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.022, 0.068), skinMat);
    palm.position.set(0, -0.012, 0.02);
    palm.castShadow = true;
    hand.add(palm);

    const fingers = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.017, 0.048), skinMat);
    fingers.position.set(0, -0.017, 0.065);
    fingers.rotation.x = 0.2;
    hand.add(fingers);

    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.028, 6, 8), skinMat);
    thumb.position.set(-side * 0.032, -0.012, 0.024);
    thumb.rotation.set(Math.PI / 2, 0, side * 0.45);
    hand.add(thumb);

    return { shoulder, elbow };
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // Set realistic natural arm poses depending on seat type
  let baseLeftShoulderX = -0.35;
  let baseRightShoulderX = -0.35;
  let baseLeftElbowX = -1.25;
  let baseRightElbowX = -1.25;

  if (isStanding) {
    baseLeftShoulderX = 0.04;
    baseRightShoulderX = 0.04;
    baseLeftElbowX = -0.18;
    baseRightElbowX = -0.18;
    leftArm.shoulder.rotation.z = -0.08;
    rightArm.shoulder.rotation.z = 0.08;
  } else if (seatKind === 'desk' || seatKind === 'executive') {
    // Typing posture: arms reach forward smoothly onto the desk / laptop keyboard
    baseLeftShoulderX = -0.52;
    baseRightShoulderX = -0.52;
    baseLeftElbowX = -1.16;
    baseRightElbowX = -1.16;
    leftArm.shoulder.rotation.z = -0.1;
    rightArm.shoulder.rotation.z = 0.1;
    leftArm.elbow.rotation.y = 0.24;
    rightArm.elbow.rotation.y = -0.24;
  } else if (seatKind === 'conference' || seatKind === 'cafe' || seatKind === 'stool') {
    // Meeting / dining posture: forearms resting relaxed toward table edge
    baseLeftShoulderX = -0.44;
    baseRightShoulderX = -0.44;
    baseLeftElbowX = -1.18;
    baseRightElbowX = -1.18;
    leftArm.shoulder.rotation.z = -0.08;
    rightArm.shoulder.rotation.z = 0.08;
    leftArm.elbow.rotation.y = 0.34;
    rightArm.elbow.rotation.y = -0.34;
  } else {
    // Lounge sofa / visitor armchair / terrace bench: relaxed posture on armrests/thighs
    baseLeftShoulderX = -0.22;
    baseRightShoulderX = -0.22;
    baseLeftElbowX = -1.1;
    baseRightElbowX = -1.1;
    leftArm.shoulder.rotation.z = -0.14;
    rightArm.shoulder.rotation.z = 0.14;
    leftArm.elbow.rotation.y = 0.15;
    rightArm.elbow.rotation.y = -0.15;
  }

  leftArm.shoulder.rotation.x = baseLeftShoulderX;
  rightArm.shoulder.rotation.x = baseRightShoulderX;
  leftArm.elbow.rotation.x = baseLeftElbowX;
  rightArm.elbow.rotation.x = baseRightElbowX;

  // =========================================================================
  // 4. NECK & SCULPTED ANATOMICAL HEAD (WITH BLINKING EYELIDS, MOUTH & HAIR)
  // =========================================================================
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.51, 0.01);
  torsoPivot.add(headPivot);

  if (!hideHeadForFpv) {
    // Anatomical Neck
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.056, 0.095, 16), skinMat);
    neck.position.set(0, 0.025, -0.005);
    neck.castShadow = true;
    headPivot.add(neck);

    // Sculpted Head with Painted Facial Features
    const headMesh = new THREE.Mesh(getSculptedHeadGeometry(), faceMat);
    headMesh.position.set(0, 0.135, 0.005);
    headMesh.castShadow = true;
    headMesh.receiveShadow = true;
    headPivot.add(headMesh);

    // 3D Sculpted Nose Bridge & Tip
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.013, 0.036, 10), skinMat);
    nose.position.set(0, 0.13, 0.104);
    nose.rotation.x = Math.PI * 0.42;
    headPivot.add(nose);

    const noseTip = new THREE.Mesh(new THREE.SphereGeometry(0.0105, 10, 8), skinMat);
    noseTip.position.set(0, 0.123, 0.111);
    headPivot.add(noseTip);

    // 3D Sculpted Ears
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 10), skinMat);
      ear.scale.set(0.42, 1.15, 0.72);
      ear.position.set(side * 0.094, 0.132, -0.002);
      headPivot.add(ear);
    }

    // Animated 3D Eyelids (skin-toned curved shields positioned right in front of eyes for blinking!)
    const lidGeo = new THREE.SphereGeometry(0.0155, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5);
    const leftLid = new THREE.Mesh(lidGeo, skinMat);
    leftLid.position.set(-0.032, 0.147, 0.088);
    leftLid.scale.set(1.15, 0.05, 0.85);
    headPivot.add(leftLid);

    const rightLid = new THREE.Mesh(lidGeo, skinMat);
    rightLid.position.set(0.032, 0.147, 0.088);
    rightLid.scale.set(1.15, 0.05, 0.85);
    headPivot.add(rightLid);

    // Animated Speaking Mouth Aperture (opens organically when talking on LiveKit!)
    const speakingMouth = new THREE.Mesh(
      new THREE.SphereGeometry(0.014, 12, 8),
      new THREE.MeshStandardMaterial({ color: '#5A2220', roughness: 0.7 }),
    );
    speakingMouth.position.set(0, 0.089, 0.091);
    speakingMouth.scale.set(1.3, 0.05, 0.55);
    speakingMouth.visible = false;
    headPivot.add(speakingMouth);

    // Optional Sculpted 3D Beard Contour
    if (cfg.facialHair === 'beard') {
      const beard = new THREE.Mesh(
        new THREE.SphereGeometry(0.088, 18, 12, 0, Math.PI * 2, Math.PI * 0.52, Math.PI * 0.45),
        hairMat,
      );
      beard.scale.set(0.95, 1.04, 0.96);
      beard.position.set(0, 0.118, 0.016);
      headPivot.add(beard);
    }

    // Optional Stylish Eyeglasses
    if (cfg.glasses) {
      const glasses = buildEyeglasses();
      glasses.position.set(0, 0.135, 0.005);
      headPivot.add(glasses);
    }

    // Sculpted 3D Hairstyle
    const hairGroup = buildHairMesh(cfg.hairStyle, hairMat);
    hairGroup.position.set(0, 0.135, 0.005);
    headPivot.add(hairGroup);

    // Keep references to lids & speaking mouth
    const { voiceRing, voiceRingOuter } = attachVoiceFloorRings(root, isSelf);

    return {
      root,
      membershipId: person.membershipId,
      seatId,
      seatKind,
      headPivot,
      torsoPivot,
      leftShoulder: leftArm.shoulder,
      rightShoulder: rightArm.shoulder,
      leftElbow: leftArm.elbow,
      rightElbow: rightArm.elbow,
      leftLid,
      rightLid,
      speakingMouth,
      voiceRing,
      voiceRingOuter,
      nameAnchorLocalY: isStanding ? 1.88 : seatHeight + 1.06,
      phaseOffset: (seed % 1000) / 100,
      baseLeftElbowX,
      baseRightElbowX,
      baseLeftShoulderX,
      baseRightShoulderX,
    };
  }

  // FPV hidden-head lightweight return
  const dummyLid = new THREE.Mesh();
  const dummyMouth = new THREE.Mesh();
  const { voiceRing, voiceRingOuter } = attachVoiceFloorRings(root, isSelf);
  return {
    root,
    membershipId: person.membershipId,
    seatId,
    seatKind,
    headPivot,
    torsoPivot,
    leftShoulder: leftArm.shoulder,
    rightShoulder: rightArm.shoulder,
    leftElbow: leftArm.elbow,
    rightElbow: rightArm.elbow,
    leftLid: dummyLid,
    rightLid: dummyLid,
    speakingMouth: dummyMouth,
    voiceRing,
    voiceRingOuter,
    nameAnchorLocalY: seatHeight + 1.06,
    phaseOffset: (seed % 1000) / 100,
    baseLeftElbowX,
    baseRightElbowX,
    baseLeftShoulderX,
    baseRightShoulderX,
  };
}

function createDressShoe(mat: THREE.Material): THREE.Group {
  const shoe = new THREE.Group();
  const sole = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.018, 0.21), mat);
  sole.position.set(0, 0.009, 0.02);
  sole.castShadow = true;
  shoe.add(sole);

  const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.038, 0.11, 6, 12), mat);
  upper.rotation.x = Math.PI / 2;
  upper.scale.set(1.05, 1.0, 0.72);
  upper.position.set(0, 0.038, 0.025);
  upper.castShadow = true;
  shoe.add(upper);

  return shoe;
}

function attachVoiceFloorRings(
  root: THREE.Group,
  isSelf: boolean,
): { voiceRing: THREE.Mesh; voiceRingOuter: THREE.Mesh } {
  const voiceRing = new THREE.Mesh(
    new THREE.RingGeometry(0.36, 0.42, 36),
    new THREE.MeshBasicMaterial({
      color: isSelf ? '#2F8F5B' : '#34A867',
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  voiceRing.rotation.x = -Math.PI / 2;
  voiceRing.position.y = 0.015;
  root.add(voiceRing);

  const voiceRingOuter = new THREE.Mesh(
    new THREE.RingGeometry(0.45, 0.49, 36),
    new THREE.MeshBasicMaterial({
      color: '#58C48B',
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  voiceRingOuter.rotation.x = -Math.PI / 2;
  voiceRingOuter.position.y = 0.014;
  root.add(voiceRingOuter);

  return { voiceRing, voiceRingOuter };
}

/**
 * Updates living human animations every frame:
 * - Subtle natural breathing
 * - Randomized natural eye blinking
 * - Social gaze awareness (glancing toward active speaker in the room!)
 * - Speaking lip-sync, head nods, conversational hand gestures & pulsing floor voice wave
 * - Realistic subtle keyboard typing motion at work desks
 */
export function animateHumanRig(
  rig: HumanRigHandle,
  elapsed: number,
  state: {
    isSpeaking: boolean;
    status: PresenceStateDTO['status'];
    activeSpeakerWorldPos?: THREE.Vector3 | null;
  },
): void {
  const t = elapsed + rig.phaseOffset;

  // 1. Gentle living breathing chest motion
  const breath = Math.sin(t * 1.45);
  rig.torsoPivot.scale.y = 1 + breath * 0.012;
  rig.torsoPivot.rotation.z = Math.sin(t * 0.42) * 0.015;

  // 2. Natural periodic blinking (every ~4.2 seconds, 140ms blink duration)
  const blinkCycle = t % 4.3;
  const isBlinking = blinkCycle > 4.14;
  const blinkAmount = isBlinking ? Math.sin(((blinkCycle - 4.14) / 0.16) * Math.PI) : 0;
  const lidScaleY = 0.05 + blinkAmount * 0.98;
  rig.leftLid.scale.y = lidScaleY;
  rig.rightLid.scale.y = lidScaleY;

  // 3. Head gaze: look smoothly toward active speaker if another coworker is talking!
  let targetYaw = Math.sin(t * 0.35) * 0.14;
  let targetPitch =
    rig.seatKind === 'desk' || rig.seatKind === 'executive'
      ? 0.06 + Math.sin(t * 0.6) * 0.03
      : Math.sin(t * 0.5) * 0.03;

  if (!state.isSpeaking && state.activeSpeakerWorldPos) {
    const worldPos = new THREE.Vector3();
    rig.root.getWorldPosition(worldPos);
    const toSpeaker = state.activeSpeakerWorldPos.clone().sub(worldPos);
    if (toSpeaker.lengthSq() > 0.1) {
      const worldAngle = Math.atan2(toSpeaker.x, toSpeaker.z);
      let relAngle = worldAngle - rig.root.rotation.y;
      // Wrap to [-PI, PI]
      while (relAngle > Math.PI) relAngle -= Math.PI * 2;
      while (relAngle < -Math.PI) relAngle += Math.PI * 2;
      // Clamp cleanly to natural comfortable human neck range (±42 deg)
      targetYaw = THREE.MathUtils.clamp(relAngle, -0.74, 0.74);
      targetPitch = -0.02;
    }
  }

  if (state.isSpeaking) {
    // Expressive conversational head motion & lip animation
    targetPitch += Math.sin(t * 5.2) * 0.065;
    targetYaw += Math.sin(t * 2.1) * 0.11;

    rig.speakingMouth.visible = true;
    const talkWave = Math.abs(Math.sin(t * 11.5) * Math.cos(t * 6.3));
    rig.speakingMouth.scale.y = 0.25 + talkWave * 0.95;

    // Gentle conversational hand gesture with right arm
    rig.rightShoulder.rotation.x = rig.baseRightShoulderX - 0.12 - Math.sin(t * 3.8) * 0.09;
    rig.rightElbow.rotation.x = rig.baseRightElbowX - 0.16 - Math.cos(t * 4.4) * 0.12;
    rig.leftElbow.rotation.x = rig.baseLeftElbowX + Math.sin(t * 2.7) * 0.05;
  } else {
    rig.speakingMouth.visible = false;

    if (
      (rig.seatKind === 'desk' || rig.seatKind === 'executive') &&
      (state.status === 'WORKING' || state.status === 'BUSY' || state.status === 'AVAILABLE')
    ) {
      // Subtle realistic keyboard typing finger/forearm rhythm
      const typingBurst = Math.sin(t * 0.65) > -0.35 ? 1 : 0.15;
      rig.leftShoulder.rotation.x = rig.baseLeftShoulderX;
      rig.rightShoulder.rotation.x = rig.baseRightShoulderX;
      rig.leftElbow.rotation.x = rig.baseLeftElbowX + Math.sin(t * 9.2) * 0.025 * typingBurst;
      rig.rightElbow.rotation.x = rig.baseRightElbowX + Math.cos(t * 8.6) * 0.025 * typingBurst;
    } else {
      rig.leftShoulder.rotation.x = rig.baseLeftShoulderX;
      rig.rightShoulder.rotation.x = rig.baseRightShoulderX;
      rig.leftElbow.rotation.x = rig.baseLeftElbowX + breath * 0.02;
      rig.rightElbow.rotation.x = rig.baseRightElbowX - breath * 0.02;
    }
  }

  // Smooth exponential damping on neck rotation
  rig.headPivot.rotation.y += (targetYaw - rig.headPivot.rotation.y) * 0.08;
  rig.headPivot.rotation.x += (targetPitch - rig.headPivot.rotation.x) * 0.08;

  // 4. Live Acoustic Floor Rings when actively speaking
  const ringMat = rig.voiceRing.material as THREE.MeshBasicMaterial;
  const outerMat = rig.voiceRingOuter.material as THREE.MeshBasicMaterial;
  if (state.isSpeaking) {
    const pulse = (elapsed * 1.45) % 1;
    ringMat.opacity = 0.58;
    rig.voiceRing.scale.setScalar(1 + Math.sin(elapsed * 6) * 0.04);

    outerMat.opacity = (1 - pulse) * 0.55;
    rig.voiceRingOuter.scale.setScalar(1 + pulse * 0.52);
  } else {
    ringMat.opacity = Math.max(0, ringMat.opacity - 0.08);
    outerMat.opacity = Math.max(0, outerMat.opacity - 0.08);
  }
}
