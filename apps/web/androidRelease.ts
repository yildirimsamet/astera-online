import { readFileSync, realpathSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { isAbsolute, join, relative, sep } from 'node:path';
import { z } from 'zod';
import { mobileBuild } from './mobileBuild.js';

const STORE_APP_ID = 'space.asteraonline.app';
const firebaseSchema = z.object({ client: z.array(z.object({
  client_info: z.object({ android_client_info: z.object({ package_name: z.string() }) }),
})) });

/**
 * Without the Firebase file the store app closes the moment it asks for push alerts (Play v16, built in
 * a checkout that lacked the gitignored copy). The build takes it from its private place, as it takes
 * the upload key, and copies it into the Android project itself.
 */
function requireFirebase(path: string): void {
  let parsed: unknown;
  try { parsed = JSON.parse(readFileSync(path, 'utf8')); }
  catch { throw new Error(`Unreadable google-services.json at ${path}`); }
  const firebase = firebaseSchema.safeParse(parsed);
  if (!firebase.success || !firebase.data.client.some(client => client.client_info.android_client_info.package_name === STORE_APP_ID)) {
    throw new Error(`google-services.json has no Firebase client for ${STORE_APP_ID}`);
  }
}

/** Node-only signing inputs. Passwords never become VITE variables or artifact metadata. */
const ADMOB_SAMPLE_APP_ID = 'ca-app-pub-3940256099942544~3347511713';

export function androidRelease(env: Record<string, string | undefined>, repositoryRoot: string) {
  if (env.VITE_ASTERA_PLATFORM !== 'native-production') throw new Error('Android release requires native-production');
  mobileBuild(env);
  const required = (name: string): string => {
    const value = env[name];
    if (!value) throw new Error(`Missing ${name}`);
    return value;
  };
  const code = required('ASTERA_ANDROID_VERSION_CODE');
  if (!/^[1-9]\d*$/.test(code) || Number(code) > 2_100_000_000) throw new Error('Invalid ASTERA_ANDROID_VERSION_CODE');
  const versionName = required('ASTERA_ANDROID_VERSION_NAME');
  if (!versionName.trim() || /[\r\n\0]/.test(versionName)) throw new Error('Invalid ASTERA_ANDROID_VERSION_NAME');
  const keyAlias = required('ASTERA_ANDROID_KEY_ALIAS');
  if (!/^[a-zA-Z0-9._-]{1,64}$/.test(keyAlias)) throw new Error('Invalid ASTERA_ANDROID_KEY_ALIAS');
  // Google's sample App ID serves only test ads; a store build must carry the real one.
  const admobAppId = required('ASTERA_ADMOB_APP_ID');
  if (!/^ca-app-pub-\d{16}~\d{10}$/.test(admobAppId) || admobAppId === ADMOB_SAMPLE_APP_ID) throw new Error('Invalid ASTERA_ADMOB_APP_ID');
  // RevenueCat Android key (when configured for Play Billing).
  const rcKey = (env.VITE_REVENUECAT_ANDROID_KEY ?? '').trim();
  if (rcKey && !/^goog_[a-zA-Z0-9_-]{6,}$/.test(rcKey)) throw new Error('Invalid VITE_REVENUECAT_ANDROID_KEY');
  // Meta Android App Events credentials (must both be valid when either is supplied).
  const metaAppId = (env.ASTERA_META_APP_ID ?? '').trim();
  const metaClientToken = (env.ASTERA_META_CLIENT_TOKEN ?? '').trim();
  if (metaAppId || metaClientToken) {
    if (!/^\d{15,20}$/.test(metaAppId)) throw new Error('Invalid ASTERA_META_APP_ID');
    if (!/^[a-zA-Z0-9_-]{16,128}$/.test(metaClientToken)) throw new Error('Invalid ASTERA_META_CLIENT_TOKEN');
  }
  const repository = realpathSync(repositoryRoot);
  const privateFile = (name: string, input = required(name)): string => {
    if (!isAbsolute(input)) throw new Error(`${name} must be an absolute private file path`);
    let path: string;
    try { path = realpathSync(input); } catch { throw new Error(`Missing ${name} file`); }
    const location = relative(repository, path);
    if (location === '' || !isAbsolute(location) && location !== '..' && !location.startsWith(`..${sep}`)) {
      throw new Error(`${name} must remain outside the repository`);
    }
    const stat = statSync(path);
    if (!stat.isFile()) throw new Error(`${name} must be a regular file`);
    if ((stat.mode & 0o077) !== 0) throw new Error(`${name} requires private permissions (0600)`);
    return path;
  };
  const keystorePath = privateFile('ASTERA_ANDROID_KEYSTORE_PATH');
  const passwordFile = privateFile('ASTERA_ANDROID_PASSWORD_FILE');
  if (!readFileSync(passwordFile, 'utf8').split(/\r?\n/, 1)[0]) throw new Error('Empty ASTERA_ANDROID_PASSWORD_FILE');
  const firebaseFile = privateFile('ASTERA_ANDROID_FIREBASE_FILE',
    env.ASTERA_ANDROID_FIREBASE_FILE ?? join(env.HOME ?? homedir(), '.local/share/astera/firebase/google-services.json'));
  requireFirebase(firebaseFile);
  // The previous Play release the new AAB is compared with (aabInventory.ts); `none` only for a first release.
  const previous = required('ASTERA_ANDROID_PREVIOUS_AAB');
  let previousAab: string | null = null;
  if (previous !== 'none') {
    if (!isAbsolute(previous)) throw new Error('ASTERA_ANDROID_PREVIOUS_AAB must be an absolute path or none');
    let stat;
    try { stat = statSync(previous); } catch { throw new Error('Missing ASTERA_ANDROID_PREVIOUS_AAB file'); }
    if (!stat.isFile()) throw new Error('ASTERA_ANDROID_PREVIOUS_AAB must be a file');
    previousAab = previous;
  }
  const allowRemoved = (env.ASTERA_ANDROID_ALLOW_REMOVED ?? '').split(',').map(item => item.trim()).filter(Boolean);
  return { versionCode: Number(code), versionName, signing: { keystorePath, passwordFile, keyAlias }, firebaseFile, previousAab, allowRemoved };
}
