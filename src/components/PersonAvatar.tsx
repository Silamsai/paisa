import { useContext, type ReactNode } from 'react';
import { ContactPhotosContext, personKey } from '../lib/contactPhotos';

const COLORS = ['#4f46e5', '#0f766e', '#be185d', '#b45309', '#1d4ed8', '#7e22ce', '#15803d', '#b91c1c'];

interface PersonAvatarProps {
  name: string;
  /** Shows this instead of the person's saved photo, such as one not saved yet. */
  photo?: string;
  /** Shown when there is no photo. Defaults to the first letter of the name. */
  fallback?: ReactNode;
}

export function PersonAvatar({ name, photo, fallback }: PersonAvatarProps) {
  const key = personKey(name);
  const saved = useContext(ContactPhotosContext)[key];
  const src = photo ?? saved;

  if (src) {
    return (
      <img
        src={src}
        alt=""
        referrerPolicy="no-referrer"
        className="w-10 h-10 rounded-full object-cover shrink-0 bg-slate-100"
      />
    );
  }
  if (fallback) return fallback;

  const total = Array.from(key).reduce((sum, char) => sum + char.charCodeAt(0), 0);
  return (
    <span
      aria-hidden="true"
      className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 text-base font-semibold"
      style={{ background: COLORS[total % COLORS.length], color: '#ffffff' }}
    >
      {(Array.from(name.trim())[0] ?? '?').toUpperCase()}
    </span>
  );
}
