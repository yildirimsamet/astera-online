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
  DEUTERIUM_DRILL: {"sheet": [1168, 252], "cell": [292, 252], "foot": [146, 158], "half": 150, "frames": {"T1": [0, 0, 129], "T2": [292, 0, 154], "T3": [584, 0, 137], "RUIN": [876, 0, 118]}},
  SHIPYARD: {"sheet": [1168, 250], "cell": [292, 250], "foot": [146, 155], "half": 150, "frames": {"T1": [0, 0, 117], "T2": [292, 0, 151], "T3": [584, 0, 140], "RUIN": [876, 0, 109]}},
  FLEET_HANGAR: {"sheet": [1552, 308], "cell": [388, 308], "foot": [194, 187], "half": 200, "frames": {"T1": [0, 0, 106], "T2": [388, 0, 145], "T3": [776, 0, 182], "RUIN": [1164, 0, 117]}},
  RESEARCH_LAB: {"sheet": [1168, 254], "cell": [292, 254], "foot": [146, 159], "half": 150, "frames": {"T1": [0, 0, 143], "T2": [292, 0, 150], "T3": [584, 0, 155], "RUIN": [876, 0, 102]}},
  CLAN_HANGAR: {"sheet": [1168, 250], "cell": [292, 250], "foot": [146, 155], "half": 150, "frames": {"T1": [0, 0, 145], "T2": [292, 0, 145], "T3": [584, 0, 151], "RUIN": [876, 0, 138]}},
  REPAIR_YARD: {"sheet": [1168, 264], "cell": [292, 264], "foot": [146, 170], "half": 150, "frames": {"T1": [0, 0, 151], "T2": [292, 0, 151], "T3": [584, 0, 165], "RUIN": [876, 0, 141]}},
  MORTAR: {"sheet": [1168, 244], "cell": [292, 244], "foot": [146, 149], "half": 150, "frames": {"T1": [0, 0, 103], "T2": [292, 0, 135], "T3": [584, 0, 144], "RUIN": [876, 0, 115]}},
  THORN: {"sheet": [1168, 258], "cell": [292, 258], "foot": [146, 163], "half": 150, "frames": {"T1": [0, 0, 117], "T2": [292, 0, 131], "T3": [584, 0, 158], "RUIN": [876, 0, 116]}},
  ARC_PYLON: {"sheet": [792, 172], "cell": [198, 172], "foot": [99, 106], "half": 100, "frames": {"T1": [0, 0, 84], "T2": [198, 0, 102], "T3": [396, 0, 97], "RUIN": [594, 0, 54]}},
  RADAR_STATION: {"sheet": [1168, 250], "cell": [292, 250], "foot": [146, 156], "half": 150, "frames": {"T1": [0, 0, 99], "T2": [292, 0, 151], "T3": [584, 0, 148], "RUIN": [876, 0, 102]}},
  PROBE_BATTERY: {"sheet": [792, 170], "cell": [198, 170], "foot": [99, 103], "half": 100, "frames": {"T1": [0, 0, 66], "T2": [198, 0, 88], "T3": [396, 0, 99], "RUIN": [594, 0, 74]}},
  MINING_DOCK: {"sheet": [1168, 252], "cell": [292, 252], "foot": [146, 157], "half": 150, "frames": {"T1": [0, 0, 101], "T2": [292, 0, 153], "T3": [584, 0, 144], "RUIN": [876, 0, 122]}},
  WEAPONS_WORKSHOP: {"sheet": [1168, 220], "cell": [292, 220], "foot": [146, 125], "half": 150, "frames": {"T1": [0, 0, 102], "T2": [292, 0, 120], "T3": [584, 0, 116], "RUIN": [876, 0, 103]}},
  INTERCEPT_RAMP: {"sheet": [1168, 250], "cell": [292, 250], "foot": [146, 155], "half": 150, "frames": {"T1": [0, 0, 146], "T2": [292, 0, 150], "T3": [584, 0, 142], "RUIN": [876, 0, 119]}},
  LAUNCH_PAD: {"sheet": [1168, 254], "cell": [292, 254], "foot": [146, 159], "half": 150, "frames": {"T1": [0, 0, 112], "T2": [292, 0, 151], "T3": [584, 0, 154], "RUIN": [876, 0, 80]}},
  ALLOY_STORAGE: {"sheet": [876, 984], "cell": [292, 246], "foot": [146, 151], "half": 150, "frames": {"T1_EMPTY": [0, 0, 145], "T1_HALF": [292, 0, 145], "T1_FULL": [584, 0, 129], "T2_EMPTY": [0, 246, 146], "T2_HALF": [292, 246, 146], "T2_FULL": [584, 246, 129], "T3_EMPTY": [0, 492, 145], "T3_HALF": [292, 492, 145], "T3_FULL": [584, 492, 129], "RUIN": [0, 738, 122]}},
  CRYSTAL_STORAGE: {"sheet": [876, 1008], "cell": [292, 252], "foot": [146, 158], "half": 150, "frames": {"T1_EMPTY": [0, 0, 128], "T1_HALF": [292, 0, 128], "T1_FULL": [584, 0, 133], "T2_EMPTY": [0, 252, 132], "T2_HALF": [292, 252, 133], "T2_FULL": [584, 252, 139], "T3_EMPTY": [0, 504, 143], "T3_HALF": [292, 504, 144], "T3_FULL": [584, 504, 151], "RUIN": [0, 756, 142]}},
  DEUTERIUM_STORAGE: {"sheet": [876, 984], "cell": [292, 246], "foot": [146, 151], "half": 150, "frames": {"T1_EMPTY": [0, 0, 146], "T1_HALF": [292, 0, 144], "T1_FULL": [584, 0, 144], "T2_EMPTY": [0, 246, 146], "T2_HALF": [292, 246, 145], "T2_FULL": [584, 246, 143], "T3_EMPTY": [0, 492, 142], "T3_HALF": [292, 492, 144], "T3_FULL": [584, 492, 144], "RUIN": [0, 738, 139]}},
  BASTION: {"sheet": [1168, 520], "cell": [292, 260], "foot": [146, 165], "half": 150, "frames": {"T1_DL": [0, 0, 129], "T1_UL": [292, 0, 151], "T2_DL": [584, 0, 128], "T2_UL": [876, 0, 143], "T3_DL": [0, 260, 160], "T3_UL": [292, 260, 160], "RUIN": [584, 260, 121]}},
  HARPOON: {"sheet": [1168, 520], "cell": [292, 260], "foot": [146, 166], "half": 150, "frames": {"T1_DL": [0, 0, 128], "T1_UL": [292, 0, 146], "T2_DL": [584, 0, 156], "T2_UL": [876, 0, 162], "T3_DL": [0, 260, 140], "T3_UL": [292, 260, 149], "RUIN": [584, 260, 149]}},
  BUILDER_DOCK: {"sheet": [594, 172], "cell": [198, 172], "foot": [99, 106], "half": 100, "frames": {"HOME": [0, 0, 89], "AWAY": [198, 0, 77], "RUIN": [396, 0, 101]}},
  DRONE: {"sheet": [98, 102], "cell": [98, 102], "foot": [48, 53], "half": 50, "frames": {"DRONE": [0, 0, 49]}},
  SITE: {"sheet": [584, 230], "cell": [292, 230], "foot": [146, 135], "half": 150, "frames": {"START": [0, 0, 84], "FRAME": [292, 0, 131]}},
  TRAPS: {"sheet": [416, 74], "cell": [104, 74], "foot": [52, 42], "half": 50, "frames": {"PLASMA_MINE": [0, 0, 38], "PULSE_SPRING": [104, 0, 37], "EMP_TRAP": [208, 0, 37], "SPENT": [312, 0, 37]}},
  ENERGY_WALL: {"sheet": [192, 82], "cell": [48, 82], "foot": [24, 66], "half": 50, "frames": {"T1": [0, 0, 61], "T2": [48, 0, 55], "T3": [96, 0, 47], "RUIN": [144, 0, 47]}},
  OBSTACLES: {"sheet": [834, 512], "cell": [278, 256], "foot": [138, 188], "half": 50, "frames": {"DEBRIS": [0, 0, 105], "WRECK": [278, 0, 117], "ICE_SHARD": [556, 0, 138], "SPORE": [0, 256, 135], "ASTEROID": [278, 256, 184], "STONES": [556, 256, 118]}},
} as const satisfies Record<string, SpriteSheet>;
/** The painted floors made so far (`art/<name>.webp`). */
export const GROUNDS: readonly string[] = ["GROUND_FIELD", "GROUND_WILD"];
/** The land's rocks (`art/LAND.webp`): its size, and each kind's pictures, [x, y, w, h]. */
export const LAND_PX = [1008, 1008] as const;
export const LAND_ART = {"CLUSTER": [[6, 6, 324, 291], [342, 6, 324, 220]], "BOULDER": [[6, 6, 324, 291], [678, 6, 324, 235]], "SPIRE": [[6, 342, 225, 324]], "CRYSTAL": [[342, 342, 324, 286], [678, 342, 324, 293]], "CRATER": [[6, 678, 324, 218]], "MOUNTAIN": [[342, 678, 324, 280], [678, 6, 324, 235], [6, 342, 225, 324]]} as const;
