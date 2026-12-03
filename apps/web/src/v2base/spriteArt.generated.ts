// Written by tools/v2-base-sprites.py: where each painted frame is in its sheet (px), and its ground centre in the cell.
export interface SpriteSheet {
  /** The whole picture, and one frame of it. */
  sheet: readonly [number, number];
  cell: readonly [number, number];
  /** The ground centre inside a frame. */
  foot: readonly [number, number];
  /** Pixels from the footprint's centre to its left or right corner (a loose thing: pixels a half-diagonal of a tile). */
  half: number;
  frames: Readonly<Record<string, readonly [number, number, number]>>;
}
export const SPRITES = {
  COMMAND_CENTER: {"sheet": [1552, 342], "cell": [388, 342], "foot": [194, 220], "half": 200, "frames": {"T1": [0, 0, 152], "T2": [388, 0, 188], "T3": [776, 0, 216], "RUIN": [1164, 0, 137]}},
  ALLOY_REFINERY: {"sheet": [1168, 248], "cell": [292, 248], "foot": [146, 153], "half": 150, "frames": {"T1": [0, 0, 128], "T2": [292, 0, 149], "T3": [584, 0, 143], "RUIN": [876, 0, 103]}},
  CRYSTAL_EXTRACTOR: {"sheet": [1168, 252], "cell": [292, 252], "foot": [146, 158], "half": 150, "frames": {"T1": [0, 0, 135], "T2": [292, 0, 153], "T3": [584, 0, 141], "RUIN": [876, 0, 88]}},
  OBSTACLES: {"sheet": [714, 388], "cell": [238, 194], "foot": [118, 182], "half": 50, "frames": {"DEBRIS": [0, 0, 126], "WRECK": [238, 0, 115], "ICE_SHARD": [476, 0, 141], "SPORE": [0, 194, 121], "ASTEROID": [238, 194, 170]}},
} as const satisfies Record<string, SpriteSheet>;
/** The painted floors made so far (`art/<name>.webp`). */
export const GROUNDS: readonly string[] = ["GROUND_FIELD"];
