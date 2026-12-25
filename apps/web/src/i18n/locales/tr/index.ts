import { moderation } from './moderation.js';
import { simulator } from './simulator.js';
import { accountDeletion } from './accountDeletion.js';
import { accountSecurity } from './accountSecurity.js';
import { unknownSignal } from './unknownSignal.js';
import { honorBenefits } from './honorBenefits.js';
import { vacation } from './vacation.js';
import { ads } from './ads.js';
import { legacy } from './legacy.js';
import { notificationCenter } from './notificationCenter.js';
import { arena } from './arena.js';
import { silentSpace } from './silentSpace.js';
import { invite } from './invite.js';
import { share } from './share.js';
import { brand } from './brand.js';
import { monument } from './monument.js';
import { app, consent, document, landing, loading, servers, settings } from './entry.js';
import { chat, crash, leaderboard, menu, pendingStrip, sheet, signals, statusBar, surface, toast } from './shell.js';
import { focus, galaxy, pirate, worlds } from './world.js';
import { action, capacity, faults, itemSheet, launch, planet, planetHero, transfer, upgradeRow } from './planet.js';
import { clarity, dossier, intel, reports } from './intel.js';
import { directives, gains, notifications, units, vocabulary } from './data.js';
import { errors } from './errors.js';
import { flightBar, rangeBand, spend, counter } from './shapes.js';
import { country, onboarding } from './onboarding.js';
import { research } from './research.js';
import { rewards } from './rewards.js';
import { skins } from './skins.js';
import { seasonRecap } from './season.js';
import { chronicle } from './chronicle.js';
import { clan } from './clan.js';
import { clanWar } from './clanWar.js';
import { clanSupport } from './clanSupport.js';
import { community } from './community.js';
import { trade } from './trade.js';
import { synthesis } from './synthesis.js';
import { academy } from './academy.js';
import { convoy } from './convoy.js';
import { starter } from './starter.js';
import { away, outline, baseSwitch, bell, roomBar, dock, fleetPage, handle, hold, lane, meter, now, reportScene, repairStation, researchMap, ruler, slot, topBar, view } from './v2.js';
import { base2 } from './base2.js';
import type { Resources } from '../en/index.js';

/**
 * TÜRKÇE — çeviri değil, Türkçe yazılmış metin.
 *
 * Tip `Resources` olarak bağlandığı için İngilizcede olup burada olmayan bir
 * anahtar derleme hatasıdır; fazladan bir anahtar da öyle. `test/i18n.test.ts`
 * aynı kontrolü çalışma zamanında da yapar, çünkü tip sistemi opsiyonel bir
 * anahtarı yakalar ama boş bir dizeyi yakalamaz.
 */
export const tr: Resources = {
  simulator,
  moderation,
  accountDeletion,
  honorBenefits,
  unknownSignal,
  arena,
  brand,
  monument,
  silentSpace,
  invite,
  share,
  vacation, legacy, notificationCenter,
  ads,
  academy,
  landing,
  servers,
  app,
  crash,
  loading,
  document,
  settings,
  consent,
  statusBar,
  menu,
  leaderboard,
  chat,
  pendingStrip,
  signals,
  sheet,
  toast,
  surface,
  galaxy,
  focus,
  pirate,
  worlds,
  planet,
  faults,
  capacity,
  spend,
  rangeBand,
  flightBar,
  counter,
  itemSheet,
  upgradeRow,
  action,
  planetHero,
  launch,
  transfer,
  intel,
  reports,
  clarity,
  dossier,
  vocabulary,
  gains,
  directives,
  notifications,
  units,
  errors,
  onboarding,
  country,
  research,
  rewards,
  skins,
  seasonRecap,
  chronicle,
  clan,
  clanWar,
  clanSupport,
  community,
  trade,
  synthesis,
  convoy,
  starter,
  universe: {"open": "Evreni gör", "back": "Geri dön", "main": "Ana galaksi", "you": "Sen", "starter": "Başlangıç {{number}}", "ships_one": "{{count}} gemi", "ships_other": "{{count}} gemi"},
  hold,
  lane,
  meter,
  roomBar,
  away,
  outline,
  ruler,
  handle,
  dock,
  now,
  bell,
  topBar,
  base2,
  view,
  slot,
  fleetPage,
  repairStation,
  reportScene,
  baseSwitch,
  researchMap,
  accountSecurity,
};
