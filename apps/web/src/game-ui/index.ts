/**
 * THE GAME KIT (direction B, owner 2026-11-11). Materials in `game-ui.css`, colours in
 * `tokens.css`; every part here is built to sit beside every other one, so a screen
 * is only a composition of them. Gallery: `v2-gallery.html?view=ui-kit`.
 */
import './game-ui.css';
export { ActionRow, ActionTile, GainStat } from './actions.js';
export { Chip, GameButton, GameHold, Medallion, RoundButton, type ButtonTone, type GameButtonProps, type GameHoldProps, type HoldWeight } from './buttons.js';
export {
  BottomNav, Choices, DoorRow, GameTabs, InfoPeek, LANGUAGE_FLAG, LanguagePicker, Lever, Picker, SettingLink, Slider, TextField, Toggle, type LeverOption, type NavItem, type TabItem,
} from './controls.js';
export { ART_ICONS, ART_SIZES, ArtIcon, DOCK_ART, artIconSrc, type ArtIconId, type ArtSize } from './art.js';
export { GLYPH_IDS, Glyph, LevelStars, type GlyphId } from './icons.js';
export {
  CargoBar, CostLine, CountBadge, Dot, Emblem, FreeSlot, LevelBadge, ListRow, LockBadge, MultiplierBadge, ProgressBar, QueueSlot, RangeBars, SlotRing, slotMark, ResourceHud, RoomGauge,
  SiteRow, SiteTag, SpendBar, StatPlaque, StatusChip, StoreGauge, Timer, TimerPlate, TimerRow, type BarTone, type HudResource, type SlotState, type StatTone, type StatusTone,
  type TimerTone,
} from './readouts.js';
export { ShipCard, type ShipCardFamily, type ShipCardProps, type ShipCardState } from './ShipCard.js';
export { FitCard, FitStage, PartCard, PartRow, type PartCardFooter } from './PartCard.js';
export { PartSlots, type PartSlotView } from './PartSlots.js';
export { ShipPick, type ShipPickProps } from './ShipPick.js';
export { Banner, CoachMark, ContextCard, ContextStrip, CutPlate, Dialog, EmptyState, Fold, Plate, SectionTag, SheetFrame, StrikeFold, Well, longTitle } from './surfaces.js';
export { DropGroup, DropPanel, PickRow, Tally, type TallyPaint } from './finder.js';
export { NewsList, NewsRow, type NewsOutcome, type NewsTone } from './news.js';
export { MenuTile, ShopTile, TileGrid, type ShopFamily, type TileFact, type TileTone } from './menu.js';
export { CLAN_LEVEL_ART, ClanEmblem, ClanLevelBadge, FLAG_IDS, HONOR_ART, HonorBadge, flagTileSrc, type FlagId } from './ranks.js';
export { GemDelivery, type GemDeliveryProps } from './GemDelivery.js';
export { GOAL_STAMP_HIT_MS, GOAL_STAMP_MS, GoalCard } from './GoalCard.js';
export { BayCard, type BayCardProps } from './BayCard.js';
export { RewardTrack, trackReach, type TrackStop } from './RewardTrack.js';
export { POD_ART, POD_OPEN_MS, RewardPod, type RewardPodProps } from './RewardPod.js';
export { BattleResult, STAR_STEP_MS, type BattleResultProps, type BattleResultRow, type BattleResultShip } from './BattleResult.js';
export { COUNT_UP_S, countUp, useHaulCount } from './haulCount.js';
export { BANNER_MS, BattleBanner, starRate, BattleScore, DeployBand, FLOAT_WORD_MS, ForceBalance, FloatWord, HaulList, nextWordId, PickLine, TroopCard, type HaulRow } from './battle.js';
export { HeroAbilityButton, SkillBar, SkillButton, SkillOrb, SkillPick } from './skills.js';
export { WorldCard, type WorldFact } from './WorldCard.js';
export { GemPrize, Podium, type PodiumSpot } from './Podium.js';
export { DustCurtain } from './DustCurtain.js';
export { UnitBay, UnitCard, type UnitCardProps } from './UnitCard.js';
export { FactGrid, PortraitTile, StatBar, UnitStage, WarnPress, type Fact, type PortraitFamily, type StatFrom, type StatHue } from './info.js';
