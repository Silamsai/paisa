import { createContext, useCallback, useEffect, useState } from 'react';

/** Photo addresses by person, looked up with personKey(). Kept on this device only. */
export type ContactPhotos = Record<string, string>;

export const ContactPhotosContext = createContext<ContactPhotos>({});

const PHOTO_SIZE = 96;

export function personKey(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}

/** Crops to a small square so hundreds of photos fit in the browser's storage. */
export async function shrinkPhoto(photo: Blob): Promise<string> {
  const image = await createImageBitmap(photo);
  const side = Math.min(image.width, image.height);
  const canvas = document.createElement('canvas');
  canvas.width = PHOTO_SIZE;
  canvas.height = PHOTO_SIZE;
  canvas
    .getContext('2d')!
    .drawImage(
      image,
      (image.width - side) / 2,
      (image.height - side) / 2,
      side,
      side,
      0,
      0,
      PHOTO_SIZE,
      PHOTO_SIZE,
    );
  image.close();
  return canvas.toDataURL('image/jpeg', 0.75);
}

const storageKey = (uid: string) => `paisa_photos_${uid}`;

function readPhotos(uid: string | null): ContactPhotos {
  if (!uid) return {};
  try {
    return JSON.parse(window.localStorage.getItem(storageKey(uid)) || '{}') as ContactPhotos;
  } catch {
    return {};
  }
}

export function useContactPhotos(uid: string | null) {
  const [photos, setPhotos] = useState<ContactPhotos>({});

  useEffect(() => setPhotos(readPhotos(uid)), [uid]);

  /** An empty value removes that person's photo. Throws when the device storage is full. */
  const savePhotos = useCallback(
    (changes: ContactPhotos) => {
      if (!uid) return;
      const next = { ...readPhotos(uid), ...changes };
      for (const key of Object.keys(next)) if (!next[key]) delete next[key];
      window.localStorage.setItem(storageKey(uid), JSON.stringify(next));
      setPhotos(next);
    },
    [uid],
  );

  const clearPhotos = useCallback(() => {
    if (uid) window.localStorage.removeItem(storageKey(uid));
    setPhotos({});
  }, [uid]);

  return { photos, savePhotos, clearPhotos };
}
