import type { Contact } from '../types/finance';
import type { ImportedPerson } from './contactImport';
import { personKey, shrinkPhoto, type ContactPhotos } from './contactPhotos';
import type { ContactInput } from './firestoreService';

export function cleanPhoneNumber(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  return digits.slice(-10);
}

/** Works out who is new, and collects photos for new people and the ones already saved. */
export async function mergeImported(people: ImportedPerson[], contacts: Contact[]) {
  const known = new Set(contacts.map((c) => personKey(c.name)));
  const newItems: ContactInput[] = [];
  const newPhotos: ContactPhotos = {};
  for (const person of people) {
    const name = person.name.trim().slice(0, 80);
    const key = personKey(name);
    if (!key) continue;
    if (person.photo && !newPhotos[key]) {
      try {
        newPhotos[key] =
          typeof person.photo === 'string' ? person.photo : await shrinkPhoto(person.photo);
      } catch {
        // A picture this browser can't read: the person is still imported
      }
    }
    if (known.has(key)) continue;
    known.add(key);
    const digits = cleanPhoneNumber(person.phone);
    newItems.push({
      name,
      upiId: '',
      type: 'person',
      category: 'Family & Friends',
      notes: digits.length === 10 ? `Phone: +91 ${digits}` : person.phone ? `Phone: ${person.phone}` : '',
    });
  }
  return { newItems, newPhotos };
}
