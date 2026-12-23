import { Capacitor, registerPlugin } from '@capacitor/core';

/** `AsteraSettingsPlugin` in the Android shell. */
export interface PhoneSettingsPlugin {
  openAlerts: () => Promise<void>;
}

/** Whether this shell can open the phone's own switch for our alerts; one built before the plugin cannot. */
export const canOpenAlertSettings = (): boolean => Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('AsteraSettings');

/** Opens them. False when the phone would not; coming back re-reads the permission (`refreshPhonePermission`). */
export async function openAlertSettings(plugin: PhoneSettingsPlugin = registerPlugin<PhoneSettingsPlugin>('AsteraSettings')): Promise<boolean> {
  return plugin.openAlerts().then(() => true, () => false);
}
