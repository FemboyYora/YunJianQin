import type { InstrumentId } from '../core/music';
import type { PeriodId } from '../core/time';

function svg(content: string, extraClass = ''): string {
  return `<svg class="icon${extraClass ? ` ${extraClass}` : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${content}</svg>`;
}

export const icons = {
  logo: `<svg viewBox="0 0 32 32" fill="none" aria-hidden="true" focusable="false">
    <path d="M16 4.2c1.15 5.6 3.9 8.35 9.4 9.4-5.5 1.05-8.25 3.8-9.4 9.4-1.15-5.6-3.9-8.35-9.4-9.4 5.5-1.05 8.25-3.8 9.4-9.4Z" fill="currentColor"/>
    <path d="M24.6 21.2c-3.7 3.05-8.2 4.45-13.5 4.1" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
    <circle cx="9.2" cy="24.2" r="1.5" fill="currentColor"/>
  </svg>`,

  sliders: svg(
    '<path d="M4 6.5h7.2M15.6 6.5H20"/><circle cx="13.4" cy="6.5" r="2.2"/><path d="M4 12h2.6M11 12h9"/><circle cx="8.8" cy="12" r="2.2"/><path d="M4 17.5h9.4M17.8 17.5H20"/><circle cx="15.6" cy="17.5" r="2.2"/>',
  ),

  close: svg('<path d="M6.2 6.2 17.8 17.8M17.8 6.2 6.2 17.8"/>'),

  chevronRight: svg('<path d="m9.5 6 6 6-6 6"/>'),

  check: svg('<path d="m5 12.6 4.4 4.4L19 7.4"/>'),

  reset: svg('<path d="M4.2 10.2A8.2 8.2 0 1 1 6 17"/><path d="M4 4.8v5.4h5.4"/>'),

  keyboard: svg(
    '<rect x="3" y="5.5" width="18" height="13" rx="3.2"/><path d="M7.2 10h.01M11 10h.01M14.8 10h.01M17 13.8h.01M7 13.8h6.4"/>',
  ),

  sustain: svg(
    '<circle cx="5.6" cy="12" r="1.35" fill="currentColor" stroke="none"/><path d="M9.6 8.6c2 1.8 2 5 0 6.8M13.2 6.2c3.3 3.1 3.3 8.5 0 11.6M16.8 3.8c4.7 4.4 4.7 11.9 0 16.4"/>',
  ),

  octave: svg('<path d="m6.2 13.4 5.8-5.8 5.8 5.8M6.2 19.2l5.8-5.8 5.8 5.8"/>'),

  piano: svg(
    '<rect x="3.4" y="5" width="17.2" height="14" rx="2.4"/><path d="M8.2 12.2V19M12 12.2V19M15.8 12.2V19" opacity=".55"/><path d="M6.6 5h2.7v6.2H6.6zM10.7 5h2.6v6.2h-2.6zM14.8 5h2.6v6.2h-2.6z" fill="currentColor" stroke="none"/>',
  ),

  harp: svg(
    '<path d="M6.3 4.2c6.3.4 10.4 5.5 11.6 14.4"/><path d="M6.3 4.2V19"/><path d="M4.6 19.3c4.5 1.3 9.4.8 13.3-1.5"/><path d="M9.2 6.3v12.1M11.6 8.5v10.1M14 11.3v7.5"/>',
  ),
};

export function instrumentIcon(id: InstrumentId): string {
  return icons[id];
}

export function periodIcon(id: PeriodId): string {
  switch (id) {
    case 'lateNight':
      return svg(
        '<path d="M14.8 13.6A6.2 6.2 0 1 1 8.9 6a5 5 0 0 0 5.9 7.6Z"/><path d="M17.4 4.6v3.2M15.8 6.2h3.2"/>',
      );
    case 'dawn':
      return svg('<path d="M4.2 16.6h15.6M7.6 16.6a4.4 4.4 0 0 1 8.8 0M12 5.4v2.4M5.2 8.4l1.6 1.6M18.8 8.4l-1.6 1.6"/>');
    case 'morning':
      return svg(
        '<circle cx="12" cy="12" r="3.5"/><path d="M12 3.8v2M12 18.2v2M3.8 12h2M18.2 12h2M6.2 6.2 7.6 7.6M16.4 16.4l1.4 1.4M17.8 6.2l-1.4 1.4M7.6 16.4l-1.4 1.4"/>',
      );
    case 'afternoon':
      return svg(
        '<circle cx="13.2" cy="10.8" r="3.2"/><path d="M13.2 3.4v1.9M19.4 5.8l-1.3 1.3M20.6 11.6h-1.9M6.6 7.4l1.4 1.4M8.6 10.8H6.7"/><path d="M5.2 17.2h5.6a2.6 2.6 0 0 1 5.1 0h2.9a2.1 2.1 0 0 1 4.1.1"/>',
      );
    case 'dusk':
      return svg(
        '<path d="M3.8 16.2h16.4M7.5 16.2a4.5 4.5 0 0 1 9 0M12 4.6v3.2M8.9 7.8 12 11l3.1-3.2M6.2 19.8h11.6"/>',
      );
    case 'evening':
      return svg(
        '<path d="M14.4 14.2A5.8 5.8 0 1 1 9.2 6.8a4.7 4.7 0 0 0 5.2 7.4Z"/><path d="M17.2 13.6v2.8M15.8 15h2.8M18.6 6.2v2M17.6 7.2h2"/>',
      );
  }
}
