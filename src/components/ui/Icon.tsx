import { Image } from '@tarojs/components';
import clsx from 'clsx';

export type IconName =
  | 'lightning-bolt'
  | 'chevron-right'
  | 'chevron-down'
  | 'heart'
  | 'image'
  | 'clock'
  | 'mail'
  | 'link'
  | 'check'
  | 'user'
  | 'help'
  | 'alert-circle'
  | 'alert'
  | 'warning'
  | 'trash'
  | 'search'
  | 'close'
  | 'star-filled'
  | 'star-outline'
  | 'plus'
  | 'copy'
  | 'share';

const BASE64_CHARS =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function encodeAsciiBase64(input: string): string {
  let output = '';
  let i = 0;
  while (i < input.length) {
    const c1 = input.charCodeAt(i++);
    const hasC2 = i < input.length;
    const c2 = hasC2 ? input.charCodeAt(i++) : 0;
    const hasC3 = i < input.length;
    const c3 = hasC3 ? input.charCodeAt(i++) : 0;

    const e1 = c1 >> 2;
    const e2 = ((c1 & 3) << 4) | (c2 >> 4);
    const e3 = ((c2 & 15) << 2) | (c3 >> 6);
    const e4 = c3 & 63;

    output += BASE64_CHARS.charAt(e1);
    output += BASE64_CHARS.charAt(e2);
    output += hasC2 ? BASE64_CHARS.charAt(e3) : '=';
    output += hasC3 ? BASE64_CHARS.charAt(e4) : '=';
  }
  return output;
}

const ICON_BODY: Record<IconName, (color: string) => string> = {
  'lightning-bolt': color =>
    `<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" fill="${color}" stroke="${color}" stroke-width="1.5" stroke-linejoin="round"/>`,
  'chevron-right': color =>
    `<path d="M9 18l6-6-6-6" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`,
  'chevron-down': color =>
    `<path d="M6 9l6 6 6-6" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`,
  heart: color =>
    `<path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
  image: color =>
    `<rect x="3" y="3" width="18" height="18" rx="2" ry="2" fill="none" stroke="${color}" stroke-width="2"/><circle cx="8.5" cy="8.5" r="1.5" fill="${color}"/><path d="M21 15l-5-5L5 21" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
  clock: color =>
    `<circle cx="12" cy="12" r="9" fill="none" stroke="${color}" stroke-width="2"/><path d="M12 7v5l3 2" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
  mail: color =>
    `<rect x="2" y="4" width="20" height="16" rx="2" fill="none" stroke="${color}" stroke-width="2"/><path d="M22 6l-10 7L2 6" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
  link: color =>
    `<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
  check: color =>
    `<path d="M20 6L9 17l-5-5" fill="none" stroke="${color}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>`,
  user: color =>
    `<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="7" r="4" fill="none" stroke="${color}" stroke-width="2"/>`,
  help: color =>
    `<circle cx="12" cy="12" r="10" fill="none" stroke="${color}" stroke-width="2"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="17" r="1" fill="${color}"/>`,
  'alert-circle': color =>
    `<circle cx="12" cy="12" r="10" fill="none" stroke="${color}" stroke-width="2"/><line x1="12" y1="8" x2="12" y2="12" stroke="${color}" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="16" r="1" fill="${color}"/>`,
  alert: color =>
    `<circle cx="12" cy="12" r="10" fill="none" stroke="${color}" stroke-width="2"/><line x1="12" y1="8" x2="12" y2="12" stroke="${color}" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="16" r="1" fill="${color}"/>`,
  warning: color =>
    `<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round"/><line x1="12" y1="9" x2="12" y2="13" stroke="${color}" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="17" r="1" fill="${color}"/>`,
  trash: color =>
    `<path d="M3 6h18" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
  search: color =>
    `<circle cx="11" cy="11" r="7" fill="none" stroke="${color}" stroke-width="2"/><path d="M21 21l-4.35-4.35" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round"/>`,
  close: color =>
    `<path d="M18 6L6 18M6 6l12 12" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round"/>`,
  'star-filled': color =>
    `<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" fill="${color}" stroke="${color}" stroke-width="1.5" stroke-linejoin="round"/>`,
  'star-outline': color =>
    `<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" fill="none" stroke="${color}" stroke-width="1.8" stroke-linejoin="round"/>`,
  plus: color =>
    `<path d="M12 5v14M5 12h14" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round"/>`,
  copy: color =>
    `<rect x="9" y="9" width="13" height="13" rx="2" fill="none" stroke="${color}" stroke-width="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" fill="none" stroke="${color}" stroke-width="2"/>`,
  share: color =>
    `<circle cx="18" cy="5" r="3" fill="none" stroke="${color}" stroke-width="2"/><circle cx="6" cy="12" r="3" fill="none" stroke="${color}" stroke-width="2"/><circle cx="18" cy="19" r="3" fill="none" stroke="${color}" stroke-width="2"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49" stroke="${color}" stroke-width="2"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49" stroke="${color}" stroke-width="2"/>`,
};

const uriCache = new Map<string, string>();

export function buildIconDataUri(name: IconName, color: string): string {
  const key = `${name}:${color}`;
  const cached = uriCache.get(key);
  if (cached) return cached;

  const bodyFn = ICON_BODY[name] || ICON_BODY['alert-circle'];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">${bodyFn(color)}</svg>`;
  const uri = `data:image/svg+xml;base64,${encodeAsciiBase64(svg)}`;
  uriCache.set(key, uri);
  return uri;
}

export interface IconProps {
  name: IconName;
  size?: number | string;
  color?: string;
  className?: string;
}

export const Icon = ({
  name,
  size = 18,
  color = '#666666',
  className,
}: IconProps) => {
  const px = typeof size === 'string' ? Number(size) || 18 : size;
  const dimension = `${px}px`;

  return (
    <Image
      src={buildIconDataUri(name, color)}
      mode="aspectFit"
      className={clsx('inline-block shrink-0 align-middle', className)}
      style={{ width: dimension, height: dimension }}
    />
  );
};
