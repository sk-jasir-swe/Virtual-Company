import type {
  HumanAvatarConfig,
  HumanFacialHair,
  HumanHairStyle,
  HumanOutfitStyle,
  HumanPresentation,
  PresenceStateDTO,
} from '@vo/shared';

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

export function hashSeed(str: string): number {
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
  person: Pick<
    PresenceStateDTO,
    'membershipId' | 'fullName' | 'roleName' | 'jobTitle' | 'avatarConfig'
  >,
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
