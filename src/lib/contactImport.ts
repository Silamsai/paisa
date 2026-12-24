/** Someone read from the phone's contacts or a .vcf file. */
export interface ImportedPerson {
  name: string;
  phone: string;
  photo?: Blob | string;
}

type PickerProperty = 'name' | 'tel' | 'icon';

interface PickerNavigator {
  contacts?: {
    getProperties: () => Promise<string[]>;
    select: (
      properties: PickerProperty[],
      options?: { multiple?: boolean },
    ) => Promise<Array<{ name?: string[]; tel?: string[]; icon?: Blob[] }>>;
  };
}

const getPicker = () => (navigator as PickerNavigator).contacts;

export const canPickContacts = () => Boolean(getPicker()?.select);

export async function pickPhoneContacts(): Promise<ImportedPerson[]> {
  const picker = getPicker();
  if (!picker) return [];
  // Asking for a property the phone doesn't offer makes select() fail
  const offered = await picker.getProperties();
  const wanted = (['name', 'tel', 'icon'] as const).filter((p) => offered.includes(p));
  const selected = await picker.select(wanted, { multiple: true });
  return selected.map((entry) => ({
    name: entry.name?.[0] ?? '',
    phone: entry.tel?.[0] ?? '',
    photo: entry.icon?.[0],
  }));
}

function decodeQuotedPrintable(text: string): string {
  const bytes: number[] = [];
  for (let i = 0; i < text.length; i += 1) {
    const hex = text[i] === '=' ? text.slice(i + 1, i + 3) : '';
    if (/^[0-9a-f]{2}$/i.test(hex)) {
      bytes.push(parseInt(hex, 16));
      i += 2;
    } else {
      bytes.push(...new TextEncoder().encode(text[i]));
    }
  }
  return new TextDecoder().decode(new Uint8Array(bytes));
}

function readVcfPhoto(params: string, value: string): Blob | string | undefined {
  // Google Contacts exports a link, phones export the picture itself
  if (/^https:\/\/[\w-]+\.googleusercontent\.com\//i.test(value)) return value;
  const inline = value.match(/^data:image\/[\w+-]+;base64,(.+)$/i)?.[1];
  if (!inline && !/ENCODING=(B|BASE64)\b/i.test(params) && !/;BASE64\b/i.test(params)) return undefined;
  try {
    const binary = atob((inline ?? value).replace(/\s/g, ''));
    return new Blob([Uint8Array.from(binary, (char) => char.charCodeAt(0))]);
  } catch {
    return undefined;
  }
}

export function parseVcf(text: string): ImportedPerson[] {
  // Long values continue on the next line, in one of two styles
  const lines: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    const last = lines.length - 1;
    if (last >= 0 && /^[ \t]/.test(line)) lines[last] += line.slice(1);
    else if (last >= 0 && /^[^:]*QUOTED-PRINTABLE[^:]*:.*=$/i.test(lines[last])) {
      lines[last] = lines[last].slice(0, -1) + line;
    } else lines.push(line);
  }

  const people: ImportedPerson[] = [];
  let person: ImportedPerson = { name: '', phone: '' };
  for (const line of lines) {
    const match = line.match(/^(?:[\w-]+\.)?(BEGIN|END|FN|TEL|PHOTO)((?:;[^:]*)?):(.*)$/i);
    if (!match) continue;
    const [, field, params, raw] = match;
    const value = /QUOTED-PRINTABLE/i.test(params) ? decodeQuotedPrintable(raw) : raw.trim();
    switch (field.toUpperCase()) {
      case 'BEGIN':
        person = { name: '', phone: '' };
        break;
      case 'FN':
        person.name ||= value.replace(/\\([,;\\])/g, '$1').trim();
        break;
      case 'TEL':
        person.phone ||= value.replace(/^tel:/i, '');
        break;
      case 'PHOTO':
        person.photo ??= readVcfPhoto(params, value);
        break;
      case 'END':
        if (person.name) people.push(person);
        break;
    }
  }
  return people;
}
