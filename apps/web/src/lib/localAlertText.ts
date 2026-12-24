import { BUILDING_IDS, RESEARCH_PROJECT_IDS, SATELLITE_IDS } from '@astera/rules';
import { TREE_NODE_IDS, isBaseItemType } from '@astera/rules/base2d';
import i18n from '../i18n/index.js';
import { buildingName, hullName, hullNameFor, instrumentName, researchName, satelliteLabel } from '../i18n/names.js';
import type { LocalAlert } from './localAlerts.js';
import { REMINDER_KINDS } from './reminders.js';


/** A subject off the wire may be one this client does not know: then the line goes unnamed. */
function nameOf(alert: LocalAlert): string | null {
  const subject = alert.subject;
  if (subject === undefined) return null;
  if (alert.base) {
    const node = TREE_NODE_IDS.find(id => id === subject);
    if (alert.category === 'research' && node !== undefined) return i18n.t(`base2.tree.items.${node}.name`);
    return isBaseItemType(subject) ? i18n.t(`base2.items.${subject}`) : hullNameFor(subject, true);
  }
  if (alert.category === 'ships') return hullName(subject);
  if (alert.category === 'research') {
    const project = RESEARCH_PROJECT_IDS.find(id => id === subject);
    return project === undefined ? null : researchName(project);
  }
  const building = BUILDING_IDS.find(id => id === subject);
  if (building !== undefined) return buildingName(building);
  const satellite = SATELLITE_IDS.find(id => id === subject);
  return satellite === undefined ? instrumentName(subject) : satelliteLabel(satellite);
}

/** Worded at scheduling time, in the language the game is in then. */
export function localAlertText(alert: LocalAlert): { title: string; body: string } {
  if (alert.category === 'night') return { title: i18n.t('notificationCenter.local.night.title', { jobs: alert.count ?? 0 }), body: i18n.t('notificationCenter.local.night.body') };
  if (alert.category === 'remind') {
    const kind = REMINDER_KINDS.find(id => id === alert.subject) ?? 'day3';
    return { title: i18n.t(`notificationCenter.local.remind.${kind}.title`, { day: alert.count ?? 1 }), body: i18n.t(`notificationCenter.local.remind.${kind}.body`) };
  }
  const name = nameOf(alert);
  const world = alert.world ?? '';
  const title = i18n.t(`notificationCenter.local.title.${alert.category}`);
  if (alert.category === 'fleet') return { title, body: i18n.t('notificationCenter.local.body.fleet') };
  // A training line of more than one type: how many, and no single name for all of them.
  if (alert.category === 'ships' && alert.subject === undefined) return { title, body: i18n.t('notificationCenter.local.body.shipsMixed', { world, count: alert.count ?? 0 }) };
  const body = name === null
    ? i18n.t('notificationCenter.local.body.unnamed', { world })
    : i18n.t(`notificationCenter.local.body.${alert.category}`, { name, world, count: alert.count ?? 1 });
  return { title, body };
}
