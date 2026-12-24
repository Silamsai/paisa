import type { Contact } from '../types/finance';

/** Something written in the notepad. It can also be a reminder for a day. */
export interface Note {
  id: string;
  title: string;
  text: string;
  /** The day to be reminded, YYYY-MM-DD, or '' for none. */
  remindOn: string;
  /** How many saved pieces the text is in. */
  parts: number;
  /** When it was last changed. Newer ones are bigger. */
  changed: number;
}

export type NoteInput = Pick<Note, 'title' | 'text' | 'remindOn'>;

export const NOTE_MAX = 2000;
export const NOTE_CATEGORY = 'Note';
export const NOTE_PART_CATEGORY = 'Note part';

// The database allows 400 characters in one place. The rest is for the date and the count.
const PIECE_MAX = 330;

/** Cuts a text so that each piece fits in the database. Always gives at least one. */
export function splitNote(text: string): string[] {
  const pieces: string[] = [];
  let piece = '';
  let size = 0;
  // Goes by whole characters, so an emoji is never cut in half
  for (const letter of text) {
    // Quotes and new lines take more room once they are saved
    const more = JSON.stringify(letter).length - 2;
    if (size + more > PIECE_MAX) {
      pieces.push(piece);
      piece = '';
      size = 0;
    }
    piece += letter;
    size += more;
  }
  return [...pieces, piece];
}

export const notePartId = (id: string, part: number) => `${id}-${part}`;

export const isNoteContact = (contact: Contact) =>
  contact.category === NOTE_PART_CATEGORY ||
  (contact.category === NOTE_CATEGORY && contact.notes.startsWith('{'));

// Like an EMI, a note is saved as contacts because of the database rules. api/_paisa.js reads the first piece.
export function contactsToNotes(contacts: Contact[]): Note[] {
  const pieces = new Map(contacts.filter((c) => c.category === NOTE_PART_CATEGORY).map((c) => [c.id, c.notes]));
  const notes: Note[] = [];
  for (const contact of contacts) {
    if (contact.category !== NOTE_CATEGORY || !contact.notes.startsWith('{')) continue;
    try {
      const { text, remindOn, parts } = JSON.parse(contact.notes) as Pick<Note, 'text' | 'remindOn' | 'parts'>;
      const rest = Array.from({ length: parts - 1 }, (_, i) =>
        JSON.parse(pieces.get(notePartId(contact.id, i + 2)) ?? '""') as string,
      );
      notes.push({
        id: contact.id,
        title: contact.name,
        text: [text, ...rest].join(''),
        remindOn,
        parts,
        // Empty for a moment while it is being saved, so that one is the newest
        changed: contact.updatedAt?.toMillis() ?? Infinity,
      });
    } catch {
      // Not a note
    }
  }
  return notes.sort((a, b) => (a.changed === b.changed ? 0 : b.changed - a.changed));
}
