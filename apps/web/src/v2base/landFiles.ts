/** The land's files and the start of each one's sha256: `/assets/` is cached for a year, so a rebuilt file needs its new stamp here. */
export const LAND_FILES = {
  'colony.glb': '873bea0e',
  'colony.webp': '5411dd46',
  'floor.webp': 'fea70544',
  'land.bin': 'd338049a',
  'land.webp': '2b4a97f0',
  'relief.webp': '093f9cf2',
  'rocks.glb': '5760ea24',
  'rocks.webp': '31c2ff7a',
} as const;

export const landFile = (name: keyof typeof LAND_FILES): string => `/assets/v2base/land/${name}?v=${LAND_FILES[name]}`;
