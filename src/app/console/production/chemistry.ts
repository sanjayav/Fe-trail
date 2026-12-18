/** Heat chemistry captured from the quick form (ladle analysis), in %. */
export const CHEMISTRY_KEYS = [
  'chemistry.c',
  'chemistry.mn',
  'chemistry.si',
  'chemistry.p',
  'chemistry.s',
  'chemistry.cu',
] as const
export type ChemistryKey = (typeof CHEMISTRY_KEYS)[number]
