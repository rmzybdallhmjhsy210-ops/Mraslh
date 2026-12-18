import React from 'react';
import { Users } from 'lucide-react';
import { validateSafeImageUrl } from '../utils/chatLogic';

interface AvatarProps {
  name: string;
  src?: string;
  isGroup?: boolean;
  online?: boolean;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  sm: 'w-9 h-9 text-xs',
  md: 'w-11 h-11 text-sm',
  lg: 'w-12 h-12 text-base',
  xl: 'w-20 h-20 text-2xl',
};

const PALETTES = [
  'bg-[#0D7C66] text-white',
  'bg-[#0F766E] text-white',
  'bg-[#1D4ED8] text-white',
  'bg-[#6D28D9] text-white',
  'bg-[#B45309] text-white',
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'ت';
  if (parts.length === 1) return parts[0].slice(0, 2);
  return `${parts[0][0]}${parts[1][0]}`;
}

function getPaletteIndex(name: string): number {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return hash % PALETTES.length;
}

export function Avatar({ name, src, isGroup, online, size = 'md' }: AvatarProps) {
  const safeSrc = validateSafeImageUrl(src) || (src && src.startsWith('https://') ? src : undefined);

  return (
    <div className={`relative inline-flex shrink-0 ${SIZE_CLASSES[size]}`}>
      {safeSrc ? (
        <img
          src={safeSrc}
          alt={name}
          className="w-full h-full rounded-full object-cover border border-slate-200 dark:border-slate-700"
        />
      ) : (
        <div
          className={`w-full h-full rounded-full flex items-center justify-center font-semibold select-none ${
            PALETTES[getPaletteIndex(name)]
          }`}
        >
          {isGroup ? <Users className="w-5 h-5" /> : getInitials(name)}
        </div>
      )}

      {online && !isGroup && (
        <span
          aria-label="متصل الآن"
          className="absolute bottom-0 left-0 w-3 h-3 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#111B21]"
        />
      )}
    </div>
  );
}
