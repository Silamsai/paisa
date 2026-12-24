import { useState } from 'react';

interface UserAvatarProps {
  /** The picture of the Google account. */
  photo: string | null;
  name: string;
  /** Size and text size, such as "w-11 h-11". */
  className: string;
}

/** The signed-in person's Google picture, or their first letter when there is none or it doesn't load. */
export function UserAvatar({ photo, name, className }: UserAvatarProps) {
  const [broken, setBroken] = useState('');

  if (photo && photo !== broken) {
    return (
      <img
        src={photo}
        alt=""
        referrerPolicy="no-referrer"
        onError={() => setBroken(photo)}
        className={`${className} rounded-full object-cover border border-neutral-200 shrink-0`}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={`${className} rounded-full bg-brand text-on-brand font-display font-semibold flex items-center justify-center shrink-0`}
    >
      {(Array.from(name.trim())[0] ?? 'U').toUpperCase()}
    </span>
  );
}
