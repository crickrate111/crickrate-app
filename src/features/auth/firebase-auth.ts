/**
 * Thin wrappers over React Native Firebase + Google Sign-In.
 * Firebase keeps the session on the device; our backend trusts the Firebase ID token.
 *
 * Both libraries are native modules that Expo Go doesn't include, and importing them there
 * crashes the app. They're loaded lazily and only outside Expo Go, so the rest of the app
 * (pro matches, offline scoring) still runs in Expo Go; sign-in needs the dev build.
 */
import type { ConfirmationResult, User } from '@react-native-firebase/auth';
import { TurboModuleRegistry } from 'react-native';

export type PhoneConfirmation = ConfirmationResult;
export type FirebaseUser = User;

/**
 * True when the app binary lacks the Firebase native module (Expo Go, or a build made before
 * Firebase was added). Checks for the module itself rather than guessing from the environment.
 */
export const isExpoGo = TurboModuleRegistry.get('NativeRNFBTurboApp') == null;
export const EXPO_GO_MESSAGE = 'Sign-in needs the CrickRate dev build. It isn’t available in Expo Go.';

type FirebaseAuthModule = typeof import('@react-native-firebase/auth');
type GoogleSignInModule = typeof import('@react-native-google-signin/google-signin');

function firebase(): FirebaseAuthModule {
  if (isExpoGo) throw new Error(EXPO_GO_MESSAGE);
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('@react-native-firebase/auth');
}

function google(): GoogleSignInModule {
  if (isExpoGo) throw new Error(EXPO_GO_MESSAGE);
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('@react-native-google-signin/google-signin');
}

/** Subscribes to sign-in state. In Expo Go, reports "signed out" once. */
export function subscribeToAuth(listener: (user: FirebaseUser | null) => void): () => void {
  if (isExpoGo) {
    listener(null);
    return () => {};
  }
  const { getAuth, onAuthStateChanged } = firebase();
  return onAuthStateChanged(getAuth(), listener);
}

/** The signed-in user's Firebase ID token (refreshed automatically when expired), or null. */
export async function getCurrentIdToken(): Promise<string | null> {
  if (isExpoGo) return null;
  const { getAuth, getIdToken } = firebase();
  const user = getAuth().currentUser;
  return user ? getIdToken(user) : null;
}

let googleConfigured = false;
function configureGoogle() {
  if (googleConfigured) return;
  const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
  if (!webClientId) throw new Error('Google sign-in is not configured (EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID).');
  // The *web* client ID from the Firebase project: Firebase verifies the Google ID token against it.
  google().GoogleSignin.configure({ webClientId });
  googleConfigured = true;
}

/**
 * Normalizes what the user typed to E.164. Defaults to India (+91) for 10-digit numbers;
 * numbers typed with a leading "+" are used as-is.
 */
export function toE164(input: string): string | null {
  const trimmed = input.trim();
  if (trimmed.startsWith('+')) {
    const digits = trimmed.slice(1).replace(/\D/g, '');
    return digits.length >= 8 && digits.length <= 15 ? `+${digits}` : null;
  }
  const digits = trimmed.replace(/\D/g, '').replace(/^0/, '');
  return /^[6-9]\d{9}$/.test(digits) ? `+91${digits}` : null;
}

export function sendOtp(phoneE164: string): Promise<PhoneConfirmation> {
  const { getAuth, signInWithPhoneNumber } = firebase();
  return signInWithPhoneNumber(getAuth(), phoneE164);
}

/** Returns true when signed in, false if the user cancelled the Google sheet. */
export async function signInWithGoogle(): Promise<boolean> {
  configureGoogle();
  const { GoogleSignin, isSuccessResponse } = google();
  await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
  const response = await GoogleSignin.signIn();
  if (!isSuccessResponse(response)) return false;
  const { idToken } = response.data;
  if (!idToken) throw new Error('Google did not return an ID token.');
  const { getAuth, GoogleAuthProvider, signInWithCredential } = firebase();
  await signInWithCredential(getAuth(), GoogleAuthProvider.credential(idToken));
  return true;
}

export async function signOut() {
  if (isExpoGo) return;
  // Also clear Google's cached account so the next Google sign-in shows the account picker.
  if (googleConfigured) await google().GoogleSignin.signOut().catch(() => {});
  const { getAuth, signOut: firebaseSignOut } = firebase();
  await firebaseSignOut(getAuth());
}

/** Human-readable message for Firebase / Google Sign-In errors. */
export function authErrorMessage(err: unknown): string {
  const code = typeof err === 'object' && err && 'code' in err ? String((err as { code: unknown }).code) : '';
  if (!isExpoGo && code) {
    // Google Sign-In's codes are native constants, so compare against the library's values.
    const { statusCodes } = google();
    if (code === String(statusCodes.PLAY_SERVICES_NOT_AVAILABLE))
      return 'Google Play services is not available on this phone.';
    if (code === String(statusCodes.IN_PROGRESS)) return 'Google sign-in is already in progress.';
  }
  switch (code) {
    case 'auth/invalid-phone-number':
      return 'That phone number doesn’t look right.';
    case 'auth/invalid-verification-code':
      return 'Wrong code. Check the SMS and try again.';
    case 'auth/session-expired':
    case 'auth/code-expired':
      return 'This code has expired. Request a new one.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a while and try again.';
    case 'auth/quota-exceeded':
      return 'SMS limit reached for now. Try again later or use Google.';
    case 'auth/network-request-failed':
      return 'No internet connection.';
    case 'auth/missing-client-identifier':
    case 'auth/app-not-authorized':
      return 'This build isn’t authorized for phone sign-in yet (SHA fingerprint missing in Firebase).';
    case 'auth/user-disabled':
      return 'This account has been disabled.';
    default:
      return err instanceof Error && err.message ? err.message : 'Something went wrong. Please try again.';
  }
}
