import type { ReactElement, SVGProps } from 'react';

export type IconName =
  | 'arrow-right'
  | 'arrow-left'
  | 'arrow-up-right'
  | 'check'
  | 'shield'
  | 'bolt'
  | 'clock'
  | 'phone'
  | 'mail'
  | 'pin'
  | 'chat'
  | 'close'
  | 'menu'
  | 'send'
  | 'refresh'
  | 'lock'
  | 'users'
  | 'layers'
  | 'wrench'
  | 'spark'
  | 'chevron-down'
  | 'attachment';

const paths: Record<IconName, ReactElement> = {
  'arrow-right': <path d="M4 12h15m0 0-5.5-5.5M19 12l-5.5 5.5" />,
  'arrow-left': <path d="M20 12H5m0 0 5.5-5.5M5 12l5.5 5.5" />,
  'arrow-up-right': <path d="M7 17 17 7m0 0H8m9 0v9" />,
  check: <path d="m5 12.5 4.2 4.2L19 7" />,
  shield: (
    <>
      <path d="M12 3 4.8 5.8v5.6c0 4.3 2.9 7.9 7.2 9.6 4.3-1.7 7.2-5.3 7.2-9.6V5.8L12 3Z" />
      <path d="m8.8 12 2.2 2.3 4.3-4.6" />
    </>
  ),
  bolt: <path d="M13.2 2.8 5.4 13h5.7l-.7 8.2L18.6 11h-5.8l.4-8.2Z" />,
  clock: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3.2 2" />
    </>
  ),
  phone: <path d="M7.1 3.8h2.7l1.3 4-2 1.4a13.5 13.5 0 0 0 5.7 5.7l1.4-2 4 1.3v2.7c0 1-.8 1.8-1.8 1.7C10.5 18 6 13.5 5.4 5.6c-.1-1 .7-1.8 1.7-1.8Z" />,
  mail: (
    <>
      <rect x="3.5" y="5.5" width="17" height="13" rx="2.5" />
      <path d="m4.5 7.5 7.5 5.7 7.5-5.7" />
    </>
  ),
  pin: (
    <>
      <path d="M12 21s6.5-5.6 6.5-11.4A6.5 6.5 0 0 0 5.5 9.6C5.5 15.4 12 21 12 21Z" />
      <circle cx="12" cy="9.5" r="2.3" />
    </>
  ),
  chat: <path d="M4.5 5.7h15v10.6H11l-4.8 3.4v-3.4H4.5V5.7Z" />,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  send: <path d="m3.8 11.3 16.6-7.1-4.2 16.2-4-6.3-8.4-2.8Zm8.4 2.8 5-6.3" />,
  refresh: <path d="M19.5 8.5V4.5m0 0H15.5m4 0-3.2 3.2a7 7 0 1 0 1.1 8.6" />,
  lock: (
    <>
      <rect x="5" y="10.5" width="14" height="10" rx="2.4" />
      <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
    </>
  ),
  users: (
    <>
      <circle cx="9" cy="8" r="3.2" />
      <path d="M3.5 20c.3-3.6 2.4-5.6 5.5-5.6s5.2 2 5.5 5.6M15.5 5.4a3 3 0 0 1 0 5.9M17 14.8c2.3.3 3.6 2 3.9 4.6" />
    </>
  ),
  layers: <path d="m12 3.5 8.5 4.6L12 12.7 3.5 8.1 12 3.5Zm-8.5 8 8.5 4.6 8.5-4.6M3.5 15.8l8.5 4.6 8.5-4.6" />,
  wrench: <path d="M14.8 6.3a5 5 0 0 0-6.4 6.2L3.7 17.2a2.2 2.2 0 0 0 3.1 3.1l4.7-4.7a5 5 0 0 0 6.2-6.4l-3 3-2.4-.6-.6-2.4 3.1-2.9Z" />,
  spark: <path d="m12 3 1.7 5.4L19 10l-5.3 1.6L12 17l-1.7-5.4L5 10l5.3-1.6L12 3Zm6.5 11 .9 2.6 2.6.9-2.6.9-.9 2.6-.9-2.6-2.6-.9 2.6-.9.9-2.6Z" />,
  'chevron-down': <path d="m6.5 9.5 5.5 5.5 5.5-5.5" />,
  attachment: <path d="M20.5 11.5 12 20a5 5 0 0 1-7.1-7.1l9-9a3.5 3.5 0 0 1 5 5l-9 9a2 2 0 0 1-2.8-2.8l8-8" />,
};

interface IconProps extends SVGProps<SVGSVGElement> {
  name: IconName;
  size?: number;
}

export function Icon({ name, size = 20, ...rest }: IconProps) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...rest}
    >
      {paths[name]}
    </svg>
  );
}
