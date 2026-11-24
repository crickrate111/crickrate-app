/**
 * Pick a player from the phone's contacts. Optional: hidden when the native module isn't in
 * this app binary (a dev build made before expo-contacts was added).
 */
import { requireOptionalNativeModule } from 'expo';

import { toE164 } from '@/lib/phone';

type ContactsModule = typeof import('expo-contacts');

export const contactsAvailable = requireOptionalNativeModule('ExpoContactsNext') != null;

export type PickedContact = { name: string; phones: string[] };

/** Opens the system contact picker. Resolves null if cancelled. Phones are E.164, valid ones only. */
export async function pickContact(): Promise<PickedContact | null> {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Contact, requestPermissionsAsync } = require('expo-contacts') as ContactsModule;
  const contact = await Contact.presentPicker();
  if (!contact) return null;

  async function read() {
    const [name, phones] = await Promise.all([contact!.getFullName(), contact!.getPhones()]);
    return { name, phones };
  }
  let details: Awaited<ReturnType<typeof read>>;
  try {
    details = await read();
  } catch {
    // Some Android versions need contacts permission to read the picked contact's details.
    const { granted } = await requestPermissionsAsync();
    if (!granted) throw new Error('Allow contacts access to add players from your contacts.');
    details = await read();
  }
  const phones = [...new Set(details.phones.map((p) => (p.number ? toE164(p.number) : null)).filter((p): p is string => !!p))];
  return { name: details.name?.trim() ?? '', phones };
}
