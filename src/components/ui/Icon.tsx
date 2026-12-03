/* Íconos SVG de trazo (los mismos de la versión anterior, más candado, salida y ocultar). */
import type { SVGProps } from 'react';

export const ICON_PATHS = {
  bolt: 'M13 2 4 14h7l-1 8 10-12h-7l1-8z',
  grid: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  list: 'M8 6h13 M8 12h13 M8 18h13 M3 6h.01 M3 12h.01 M3 18h.01',
  calendar: 'M4 5h16v16H4z M8 3v4 M16 3v4 M4 10h16',
  bell: 'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9 M10 21h4',
  chat: 'M21 11.5a8.5 8.5 0 0 1-12.6 7.4L3 20.5l1.6-5A8.5 8.5 0 1 1 21 11.5z',
  team: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M17 4a4 4 0 0 1 0 8 M22 21v-2a4 4 0 0 0-3-3.8',
  route: 'M6 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z M18 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4z M8 17h7.5a3.5 3.5 0 0 0 0-7h-7a3.5 3.5 0 0 1 0-7H16',
  building: 'M4 22V5h11v17 M15 10h5v12 M2 22h20 M8 9h3 M8 13h3 M8 17h3',
  helmet: 'M3 18h18 M5 18v-3a7 7 0 0 1 14 0v3 M12 8V4 M9 9.5 8 6 M15 9.5 16 6',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z M12 7v5l3 2',
  check: 'M5 12l4 4L19 6',
  shield: 'M12 2l8 4v6c0 5-8 10-8 10S4 17 4 12V6z',
  switch: 'M3 7h16 M15 3l4 4-4 4 M21 17H5 M9 13l-4 4 4 4',
  pin: 'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0z M15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
  user: 'M20 21v-2a5 5 0 0 0-5-5H9a5 5 0 0 0-5 5v2 M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0z',
  alert: 'M12 3l10 18H2z M12 10v4 M12 17.5v.01',
  x: 'M6 6l12 12 M18 6 6 18',
  download: 'M12 3v12 M7 10l5 5 5-5 M4 17v4h16v-4',
  phone: 'M5 3h4l2 5-3 2a14 14 0 0 0 6 6l2-3 5 2v4a2 2 0 0 1-2 2A17 17 0 0 1 3 5a2 2 0 0 1 2-2z',
  menu: 'M4 6h16 M4 12h16 M4 18h16',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z M16 16l5 5',
  refresh: 'M20 4v6h-6 M20 10a8 8 0 1 0 1 5',
  info: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z M12 11v6 M12 7.5v.01',
  back: 'M19 12H5 M11 6l-6 6 6 6',
  chevron: 'M9 5l7 7-7 7',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1 M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  copy: 'M9 9h11v11H9z M5 15H4V4h11v1',
  send: 'M22 2 11 13 M22 2l-7 20-4-9-9-4z',
  zap: 'M13 2 4 14h7l-1 8 10-12h-7l1-8z',
  nav: 'M3 11l18-8-8 18-2-8z',
  map: 'M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2z M9 4v14 M15 6v14',
  flag: 'M5 21V4 M5 4h11l-2 4 2 4H5',
  arrive: 'M12 21s-7-6-7-11a7 7 0 0 1 14 0c0 5-7 11-7 11z M9 10l2 2 4-4',
  edit: 'M4 20h4L19 9l-4-4L4 16z M14 6l4 4',
  traffic: 'M8 2h8v20H8z M12 6.5v.01 M12 12v.01 M12 17.5v.01',
  layers: 'M12 3 2 8l10 5 10-5z M2 13l10 5 10-5',
  chart: 'M4 20V10 M10 20V4 M16 20v-7 M22 20H2',
  moto: 'M5.5 19a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M18.5 19a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M5.5 16h6l3-6h2.5 M14 6h3l1.5 10 M8 10h4',
  right: 'M5 20v-7a4 4 0 0 1 4-4h10 M15 5l4 4-4 4',
  left: 'M19 20v-7a4 4 0 0 0-4-4H5 M9 5 5 9l4 4',
  up: 'M12 20V4 M6 10l6-6 6 6',
  expand: 'M4 9V4h5 M20 9V4h-5 M4 15v5h5 M20 15v5h-5',
  play: 'M7 4v16l13-8z',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  lock: 'M6 11h12v10H6z M8 11V7a4 4 0 0 1 8 0v4',
  logout: 'M15 4h4v16h-4 M10 8l-4 4 4 4 M6 12h11',
  eyeOff: 'M3 3l18 18 M10.6 6.1A10 10 0 0 1 12 6c6 0 10 6 10 6a17 17 0 0 1-3.2 3.8 M6.6 6.6C3.9 8.4 2 12 2 12s4 7 10 7a9.6 9.6 0 0 0 4.3-1 M9.9 9.9a3 3 0 0 0 4.2 4.2'
} as const;

export type IconName = keyof typeof ICON_PATHS;

export function Icon({ name, className = '', ...rest }: { name: IconName; className?: string } & SVGProps<SVGSVGElement>) {
  return (
    <svg className={'icon ' + className} viewBox="0 0 24 24" aria-hidden="true" focusable="false" {...rest}>
      <path d={ICON_PATHS[name] || ICON_PATHS.info} />
    </svg>
  );
}

/* Versión en texto para marcadores de mapa (HTML). */
export const iconSvg = (name: IconName) => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${ICON_PATHS[name] || ICON_PATHS.info}"/></svg>`;
