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
  SHIPYARD: {"sheet": [1168, 250], "cell": [292, 250], "foot": [146, 155], "half": 150, "frames": {"T1": [0, 0, 117], "T2": [292, 0, 151], "T3": [584, 0, 140], "RUIN": [876, 0, 109]}},
  FLEET_HANGAR: {"sheet": [1552, 308], "cell": [388, 308], "foot": [194, 187], "half": 200, "frames": {"T1": [0, 0, 106], "T2": [388, 0, 145], "T3": [776, 0, 182], "RUIN": [1164, 0, 117]}},
  RESEARCH_LAB: {"sheet": [1168, 254], "cell": [292, 254], "foot": [146, 159], "half": 150, "frames": {"T1": [0, 0, 142], "T2": [292, 0, 151], "T3": [584, 0, 154], "RUIN": [876, 0, 102]}},
  CLAN_HANGAR: {"sheet": [1168, 250], "cell": [292, 250], "foot": [146, 155], "half": 150, "frames": {"T1": [0, 0, 145], "T2": [292, 0, 145], "T3": [584, 0, 151], "RUIN": [876, 0, 138]}},
  GARRISON_BAY: {"sheet": [1168, 238], "cell": [292, 238], "foot": [146, 143], "half": 150, "frames": {"T1": [0, 0, 128], "T2": [292, 0, 130], "T3": [584, 0, 138], "RUIN": [876, 0, 103]}},
  MORTAR: {"sheet": [1168, 244], "cell": [292, 244], "foot": [146, 149], "half": 150, "frames": {"T1": [0, 0, 103], "T2": [292, 0, 135], "T3": [584, 0, 144], "RUIN": [876, 0, 115]}},
  ALLOY_STORAGE: {"sheet": [876, 488], "cell": [292, 244], "foot": [146, 150], "half": 150, "frames": {"T1_EMPTY": [0, 0, 145], "T1_HALF": [292, 0, 145], "T1_FULL": [584, 0, 129], "RUIN": [0, 244, 122], "T2_EMPTY": [0, 0, 145], "T2_HALF": [292, 0, 145], "T2_FULL": [584, 0, 129], "T3_EMPTY": [0, 0, 145], "T3_HALF": [292, 0, 145], "T3_FULL": [584, 0, 129]}},
  CRYSTAL_STORAGE: {"sheet": [876, 468], "cell": [292, 234], "foot": [146, 139], "half": 150, "frames": {"T1_EMPTY": [0, 0, 128], "T1_HALF": [292, 0, 128], "T1_FULL": [584, 0, 133], "RUIN": [0, 234, 122], "T2_EMPTY": [0, 0, 128], "T2_HALF": [292, 0, 128], "T2_FULL": [584, 0, 133], "T3_EMPTY": [0, 0, 128], "T3_HALF": [292, 0, 128], "T3_FULL": [584, 0, 133]}},
  BASTION: {"sheet": [1168, 520], "cell": [292, 260], "foot": [146, 165], "half": 150, "frames": {"T1_DL": [0, 0, 129], "T1_UL": [292, 0, 151], "T2_DL": [584, 0, 128], "T2_UL": [876, 0, 143], "T3_DL": [0, 260, 160], "T3_UL": [292, 260, 160], "RUIN": [584, 260, 121]}},
  HARPOON: {"sheet": [1168, 520], "cell": [292, 260], "foot": [146, 166], "half": 150, "frames": {"T1_DL": [0, 0, 128], "T1_UL": [292, 0, 146], "T2_DL": [584, 0, 156], "T2_UL": [876, 0, 162], "T3_DL": [0, 260, 140], "T3_UL": [292, 260, 149], "RUIN": [584, 260, 149]}},
  BUILDER_DOCK: {"sheet": [594, 172], "cell": [198, 172], "foot": [99, 106], "half": 100, "frames": {"HOME": [0, 0, 89], "AWAY": [198, 0, 77], "RUIN": [396, 0, 101]}},
  DRONE: {"sheet": [98, 102], "cell": [98, 102], "foot": [48, 53], "half": 50, "frames": {"DRONE": [0, 0, 49]}},
  OBSTACLES: {"sheet": [714, 388], "cell": [238, 194], "foot": [118, 182], "half": 50, "frames": {"DEBRIS": [0, 0, 126], "WRECK": [238, 0, 115], "ICE_SHARD": [476, 0, 141], "SPORE": [0, 194, 121], "ASTEROID": [238, 194, 170]}},
} as const satisfies Record<string, SpriteSheet>;
/** The painted floors made so far (`art/<name>.webp`). */
export const GROUNDS: readonly string[] = ["GROUND_FIELD"];
