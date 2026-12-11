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
  COMMAND_CENTER: {"sheet": [1552, 354], "cell": [388, 354], "foot": [194, 232], "half": 200, "frames": {"T1": [0, 0, 160], "T2": [388, 0, 194], "T3": [776, 0, 228], "RUIN": [1164, 0, 158]}},
  ALLOY_REFINERY: {"sheet": [1168, 248], "cell": [292, 248], "foot": [146, 154], "half": 150, "frames": {"T1": [0, 0, 146], "T2": [292, 0, 149], "T3": [584, 0, 150], "RUIN": [876, 0, 116]}},
  CRYSTAL_EXTRACTOR: {"sheet": [1168, 258], "cell": [292, 258], "foot": [146, 163], "half": 150, "frames": {"T1": [0, 0, 147], "T2": [292, 0, 158], "T3": [584, 0, 143], "RUIN": [876, 0, 101]}},
  DEUTERIUM_DRILL: {"sheet": [1168, 264], "cell": [292, 264], "foot": [146, 170], "half": 150, "frames": {"T1": [0, 0, 152], "T2": [292, 0, 164], "T3": [584, 0, 166], "RUIN": [876, 0, 141]}},
  SHIPYARD: {"sheet": [1168, 286], "cell": [292, 286], "foot": [146, 192], "half": 150, "frames": {"T1": [0, 0, 173], "T2": [292, 0, 175], "T3": [584, 0, 187], "RUIN": [876, 0, 163]}},
  FLEET_HANGAR: {"sheet": [1552, 360], "cell": [388, 360], "foot": [194, 238], "half": 200, "frames": {"T1": [0, 0, 129], "T2": [388, 0, 234], "T3": [776, 0, 218], "RUIN": [1164, 0, 155]}},
  RESEARCH_LAB: {"sheet": [1168, 268], "cell": [292, 268], "foot": [146, 173], "half": 150, "frames": {"T1": [0, 0, 121], "T2": [292, 0, 157], "T3": [584, 0, 168], "RUIN": [876, 0, 99]}},
  CLAN_HANGAR: {"sheet": [1168, 250], "cell": [292, 250], "foot": [146, 155], "half": 150, "frames": {"T1": [0, 0, 145], "T2": [292, 0, 145], "T3": [584, 0, 151], "RUIN": [876, 0, 138]}},
  REPAIR_YARD: {"sheet": [1168, 264], "cell": [292, 264], "foot": [146, 170], "half": 150, "frames": {"T1": [0, 0, 151], "T2": [292, 0, 151], "T3": [584, 0, 165], "RUIN": [876, 0, 141]}},
  MORTAR: {"sheet": [1168, 244], "cell": [292, 244], "foot": [146, 149], "half": 150, "frames": {"T1": [0, 0, 103], "T2": [292, 0, 135], "T3": [584, 0, 144], "RUIN": [876, 0, 115]}},
  THORN: {"sheet": [1168, 258], "cell": [292, 258], "foot": [146, 163], "half": 150, "frames": {"T1": [0, 0, 117], "T2": [292, 0, 131], "T3": [584, 0, 158], "RUIN": [876, 0, 116]}},
  ARC_PYLON: {"sheet": [792, 172], "cell": [198, 172], "foot": [99, 106], "half": 100, "frames": {"T1": [0, 0, 84], "T2": [198, 0, 102], "T3": [396, 0, 97], "RUIN": [594, 0, 54]}},
  RADAR_STATION: {"sheet": [1168, 260], "cell": [292, 260], "foot": [146, 165], "half": 150, "frames": {"T1": [0, 0, 116], "T2": [292, 0, 160], "T3": [584, 0, 160], "RUIN": [876, 0, 113]}},
  PROBE_BATTERY: {"sheet": [792, 170], "cell": [198, 170], "foot": [99, 103], "half": 100, "frames": {"T1": [0, 0, 66], "T2": [198, 0, 88], "T3": [396, 0, 99], "RUIN": [594, 0, 74]}},
  MINING_DOCK: {"sheet": [1168, 252], "cell": [292, 252], "foot": [146, 157], "half": 150, "frames": {"T1": [0, 0, 101], "T2": [292, 0, 153], "T3": [584, 0, 144], "RUIN": [876, 0, 122]}},
  WEAPONS_WORKSHOP: {"sheet": [1168, 220], "cell": [292, 220], "foot": [146, 125], "half": 150, "frames": {"T1": [0, 0, 102], "T2": [292, 0, 120], "T3": [584, 0, 116], "RUIN": [876, 0, 103]}},
  INTERCEPT_RAMP: {"sheet": [1168, 250], "cell": [292, 250], "foot": [146, 155], "half": 150, "frames": {"T1": [0, 0, 146], "T2": [292, 0, 150], "T3": [584, 0, 142], "RUIN": [876, 0, 119]}},
  LAUNCH_PAD: {"sheet": [1168, 252], "cell": [292, 252], "foot": [146, 158], "half": 150, "frames": {"T1": [0, 0, 120], "T2": [292, 0, 149], "T3": [584, 0, 154], "RUIN": [876, 0, 88]}},
  ALLOY_STORAGE: {"sheet": [876, 984], "cell": [292, 246], "foot": [146, 152], "half": 150, "frames": {"T1_EMPTY": [0, 0, 116], "T1_HALF": [292, 0, 117], "T1_FULL": [584, 0, 119], "T2_EMPTY": [0, 246, 135], "T2_HALF": [292, 246, 136], "T2_FULL": [584, 246, 135], "T3_EMPTY": [0, 492, 144], "T3_HALF": [292, 492, 143], "T3_FULL": [584, 492, 147], "RUIN": [0, 738, 136]}},
  CRYSTAL_STORAGE: {"sheet": [876, 1000], "cell": [292, 250], "foot": [146, 156], "half": 150, "frames": {"T1_EMPTY": [0, 0, 130], "T1_HALF": [292, 0, 127], "T1_FULL": [584, 0, 143], "T2_EMPTY": [0, 250, 143], "T2_HALF": [292, 250, 143], "T2_FULL": [584, 250, 152], "T3_EMPTY": [0, 500, 149], "T3_HALF": [292, 500, 149], "T3_FULL": [584, 500, 150], "RUIN": [0, 750, 151]}},
  DEUTERIUM_STORAGE: {"sheet": [876, 1200], "cell": [292, 300], "foot": [146, 205], "half": 150, "frames": {"T1_EMPTY": [0, 0, 161], "T1_HALF": [292, 0, 162], "T1_FULL": [584, 0, 162], "T2_EMPTY": [0, 300, 165], "T2_HALF": [292, 300, 165], "T2_FULL": [584, 300, 165], "T3_EMPTY": [0, 600, 201], "T3_HALF": [292, 600, 200], "T3_FULL": [584, 600, 200], "RUIN": [0, 900, 197]}},
  BASTION: {"sheet": [1168, 520], "cell": [292, 260], "foot": [146, 165], "half": 150, "frames": {"T1_DL": [0, 0, 129], "T1_UL": [292, 0, 151], "T2_DL": [584, 0, 128], "T2_UL": [876, 0, 143], "T3_DL": [0, 260, 160], "T3_UL": [292, 260, 160], "RUIN": [584, 260, 121]}},
  HARPOON: {"sheet": [1168, 520], "cell": [292, 260], "foot": [146, 166], "half": 150, "frames": {"T1_DL": [0, 0, 128], "T1_UL": [292, 0, 146], "T2_DL": [584, 0, 156], "T2_UL": [876, 0, 162], "T3_DL": [0, 260, 140], "T3_UL": [292, 260, 149], "RUIN": [584, 260, 149]}},
  BUILDER_DOCK: {"sheet": [594, 172], "cell": [198, 172], "foot": [99, 106], "half": 100, "frames": {"HOME": [0, 0, 89], "AWAY": [198, 0, 77], "RUIN": [396, 0, 101]}},
  DRONE: {"sheet": [98, 102], "cell": [98, 102], "foot": [48, 53], "half": 50, "frames": {"DRONE": [0, 0, 49]}},
  SITE: {"sheet": [584, 250], "cell": [292, 250], "foot": [146, 155], "half": 150, "frames": {"START": [0, 0, 103], "FRAME": [292, 0, 151]}},
  TRAPS: {"sheet": [416, 74], "cell": [104, 74], "foot": [52, 42], "half": 50, "frames": {"PLASMA_MINE": [0, 0, 38], "PULSE_SPRING": [104, 0, 37], "EMP_TRAP": [208, 0, 37], "SPENT": [312, 0, 37]}},
  ENERGY_WALL: {"sheet": [408, 136], "cell": [102, 136], "foot": [51, 97], "half": 50, "frames": {"T1": [0, 0, 93], "T2": [102, 0, 92], "T3": [204, 0, 88], "RUIN": [306, 0, 89]}},
  OBSTACLES: {"sheet": [834, 512], "cell": [278, 256], "foot": [138, 188], "half": 50, "frames": {"DEBRIS": [0, 0, 105], "WRECK": [278, 0, 117], "ICE_SHARD": [556, 0, 138], "SPORE": [0, 256, 135], "ASTEROID": [278, 256, 184], "STONES": [556, 256, 118]}},
} as const satisfies Record<string, SpriteSheet>;
/** The painted floors made so far (`art/<name>.webp`). */
export const GROUNDS: readonly string[] = ["GROUND_FIELD", "GROUND_WILD"];
/** The land's rocks (`art/LAND.webp`): its size, and each kind's pictures, [x, y, w, h]. */
export const LAND_PX = [1008, 1008] as const;
export const LAND_ART = {"CLUSTER": [[6, 6, 324, 291], [342, 6, 324, 220]], "BOULDER": [[6, 6, 324, 291], [678, 6, 324, 235]], "SPIRE": [[6, 342, 225, 324]], "CRYSTAL": [[342, 342, 324, 286], [678, 342, 324, 293]], "CRATER": [[6, 678, 324, 218]], "MOUNTAIN": [[342, 678, 324, 280], [678, 6, 324, 235], [6, 342, 225, 324]]} as const;
