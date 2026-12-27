export type IconName = keyof typeof paths;
const paths = {
  grip: <path strokeWidth="3.5" d="M8 5h.01M16 5h.01M8 12h.01M16 12h.01M8 19h.01M16 19h.01"/>,

  presentation: <><rect x="3" y="4" width="18" height="13" rx="2"/><path d="M12 17v4m-4 0h8M7 9h10m-10 4h6"/></>,
  library: <><rect x="3" y="4" width="4" height="16" rx="1"/><path d="M11 4v16M15 5l4-1 3 15-4 1z"/></>,
  help: <><circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 1 1 4.5 2.6C12 12.5 12 13 12 14m0 3h.01"/></>,
  logout: <><path d="M10 4H4v16h6M9 12h12m-5-5 5 5-5 5"/></>,
  person: <><circle cx="12" cy="8" r="4"/><path d="M4 21a8 7 0 0 1 16 0"/></>,
  video: <><rect x="2" y="5" width="14" height="14" rx="2"/><path d="m16 10 6-4v12l-6-4z"/></>,
  expand: <path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/>,
  mic: <><rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 11a7 7 0 0 0 14 0m-7 7v4"/></>,
  edit: <path d="m4 16-1 5 5-1L21 7l-4-4zM14 6l4 4"/>,
  saved: <><path d="M7 18H6a5 5 0 0 1-.7-10A7 7 0 0 1 19 9a4.5 4.5 0 0 1-1 9h-1"/><path pathLength="1" d="m8 14 3 3 5-6"/></>,
  layers: <path d="m2 7 10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5"/>,
  list: <path d="M4 6h.01M4 12h.01M4 18h.01M9 6h12M9 12h12M9 18h12"/>,
  file: <path d="M14 2H5v20h14V7zm0 0v6h5M9 12h6m-6 4h6"/>,
  eye: <><path d="M2 12q10-16 20 0-10 16-20 0"/><circle cx="12" cy="12" r="3"/></>,
  prev: <path d="m15 6-6 6 6 6"/>,
  next: <path d="m9 6 6 6-6 6"/>,
  trash: <path d="M3 6h18M9 6V3h6v3m-10 0 1 15h12l1-15M10 10v7m4-7v7"/>,
  play: <path d="M6 4v16l13-8z"/>,
  pause: <><path d="M8 5v14" /><path d="M16 5v14" /></>,
  volume: <><path d="M4 9v6h4l5 4V5L8 9z" /><path d="M16.5 8.5a5 5 0 0 1 0 7" /><path d="M19 6a8 8 0 0 1 0 12" /></>,
  mute: <><path d="M4 9v6h4l5 4V5L8 9z" /><path d="m17 9 4 6m0-6-4 6" /></>,
  save: <path d="M4 3h13l4 4v14H3V3zM8 3v6h8V3M7 21v-8h10v8"/>,
  "arrow-left": <><path d="M19 12H5" /><path d="m12 19-7-7 7-7" /></>,
  "arrow-right": <><path d="M5 12h14" /><path d="m12 5 7 7-7 7" /></>,
  "arrow-up": <><path d="M12 19V5" /><path d="m5 12 7-7 7 7" /></>,
  "arrow-down": <><path d="M12 5v14" /><path d="m19 12-7 7-7-7" /></>,
  check: <path pathLength="1" d="m5 12 4 4L19 6" />,
  "chevron-down": <path d="m6 9 6 6 6-6" />,
  close: <><path d="m18 6-12 12" /><path d="m6 6 12 12" /></>,
  download: <><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="m7 10 5 5 5-5" /><path d="M12 15V3" /></>,
  lock: <><rect x="4" y="10" width="16" height="11" rx="2" /><path d="M8 10V7a4 4 0 1 1 8 0v3" /></>,
  plus: <><path d="M12 5v14" /><path d="M5 12h14" /></>,
  search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></>,
  alert: <><path d="M12 3 2.5 20h19z" /><path d="M12 9v5" /><path d="M12 17h.01" /></>,
};

export function Icon({
  name,
  size = 16,
  className,
}: {
  name: IconName;
  size?: number;
  className?: string;
}) {
  return (
    <svg
      aria-hidden="true"
      className={className ? `icon ${className}` : "icon"}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      focusable="false"
    >
      {paths[name]}
    </svg>
  );
}

