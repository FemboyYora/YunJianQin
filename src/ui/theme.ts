import type { KeyTheme, SceneDef } from '../core/background';

const LIGHT_VARS: Record<string, string> = {
  '--ink': '#22384e',
  '--ink-soft': 'rgba(34,56,78,0.68)',
  '--ink-faint': 'rgba(34,56,78,0.44)',
  '--glass-bg': 'rgba(255,255,255,0.34)',
  '--glass-bg-hover': 'rgba(255,255,255,0.52)',
  '--glass-border': 'rgba(255,255,255,0.64)',
  '--glass-shadow': '0 18px 40px -24px rgba(25,54,85,0.45)',
  '--key-bg': 'rgba(255,255,255,0.5)',
  '--key-bg-hover': 'rgba(255,255,255,0.66)',
  '--key-border': 'rgba(255,255,255,0.8)',
  '--key-ink': '#2c4259',
  '--key-shadow':
    '0 14px 26px -16px rgba(25,54,85,0.42), 0 2px 5px rgba(25,54,85,0.08), inset 0 1px 0 rgba(255,255,255,0.88)',
  '--panel-bg': 'rgba(250,252,255,0.78)',
  '--panel-border': 'rgba(255,255,255,0.84)',
  '--panel-shadow': '0 34px 84px -30px rgba(18,42,72,0.52), 0 2px 10px rgba(18,42,72,0.06)',
  '--modal-bg': 'rgba(248,251,255,0.95)',
  '--modal-border': 'rgba(255,255,255,0.9)',
  '--chip-bg': 'rgba(255,255,255,0.5)',
  '--chip-bg-hover': 'rgba(255,255,255,0.76)',
  '--seam': 'rgba(34,56,78,0.1)',
  '--track': 'rgba(34,56,78,0.16)',
  '--scrim': 'rgba(22,44,74,0.2)',
  '--scrim-strong': 'rgba(14,32,58,0.32)',
  '--keycap-bg': 'rgba(255,255,255,0.82)',
  '--keycap-border': 'rgba(34,56,78,0.15)',
  '--keycap-shadow': '0 2px 0 rgba(34,56,78,0.14)',
  '--icon-muted': 'rgba(34,56,78,0.56)',
  '--hero-shadow': '0 2px 24px rgba(255,255,255,0.32)',
  '--glass-highlight': 'rgba(255,255,255,0.72)',
  '--switch-track': 'rgba(34,56,78,0.18)',
  '--switch-knob': '#ffffff',
  '--key-hint-bg': 'rgba(34,56,78,0.09)',
  '--key-hint-ink': 'rgba(34,56,78,0.74)',
  '--accent-hint-bg': 'rgba(255,255,255,0.2)',
  '--toast-bg': 'rgba(29,47,70,0.9)',
  '--toast-ink': '#f5f8ff',
  '--toast-border': 'rgba(255,255,255,0.12)',
};

const DARK_VARS: Record<string, string> = {
  '--ink': '#f2f5ff',
  '--ink-soft': 'rgba(235,241,255,0.72)',
  '--ink-faint': 'rgba(235,241,255,0.48)',
  '--glass-bg': 'rgba(18,28,60,0.34)',
  '--glass-bg-hover': 'rgba(30,44,86,0.52)',
  '--glass-border': 'rgba(255,255,255,0.2)',
  '--glass-shadow': '0 18px 40px -22px rgba(0,0,0,0.6)',
  '--key-bg': 'rgba(19,29,62,0.5)',
  '--key-bg-hover': 'rgba(32,46,88,0.6)',
  '--key-border': 'rgba(255,255,255,0.22)',
  '--key-ink': '#f1f5ff',
  '--key-shadow':
    '0 16px 28px -16px rgba(0,0,0,0.68), 0 2px 6px rgba(0,0,0,0.26), inset 0 1px 0 rgba(255,255,255,0.18)',
  '--panel-bg': 'rgba(18,27,58,0.72)',
  '--panel-border': 'rgba(255,255,255,0.14)',
  '--panel-shadow': '0 36px 84px -28px rgba(0,0,0,0.72), 0 2px 10px rgba(0,0,0,0.2)',
  '--modal-bg': 'rgba(19,28,58,0.95)',
  '--modal-border': 'rgba(255,255,255,0.14)',
  '--chip-bg': 'rgba(255,255,255,0.075)',
  '--chip-bg-hover': 'rgba(255,255,255,0.14)',
  '--seam': 'rgba(255,255,255,0.1)',
  '--track': 'rgba(255,255,255,0.18)',
  '--scrim': 'rgba(5,10,28,0.36)',
  '--scrim-strong': 'rgba(4,8,24,0.54)',
  '--keycap-bg': 'rgba(255,255,255,0.11)',
  '--keycap-border': 'rgba(255,255,255,0.16)',
  '--keycap-shadow': '0 2px 0 rgba(0,0,0,0.28)',
  '--icon-muted': 'rgba(235,241,255,0.62)',
  '--hero-shadow': '0 2px 24px rgba(4,10,30,0.4)',
  '--glass-highlight': 'rgba(255,255,255,0.16)',
  '--switch-track': 'rgba(255,255,255,0.16)',
  '--switch-knob': '#ffffff',
  '--key-hint-bg': 'rgba(255,255,255,0.11)',
  '--key-hint-ink': 'rgba(241,245,255,0.82)',
  '--accent-hint-bg': 'rgba(10,16,36,0.12)',
  '--toast-bg': 'rgba(243,246,255,0.94)',
  '--toast-ink': '#1b2948',
  '--toast-border': 'rgba(255,255,255,0.55)',
};

export function themeVarsFor(theme: KeyTheme): Record<string, string> {
  return theme === 'light' ? LIGHT_VARS : DARK_VARS;
}

/** 把当前时段场景的配色写到根节点上，所有组件通过 CSS 变量平滑换肤 */
export function applySceneTheme(root: HTMLElement, scene: SceneDef): void {
  root.dataset.keyTheme = scene.keyTheme;
  root.dataset.scene = scene.id;
  root.style.setProperty('--accent', scene.accent);
  root.style.setProperty('--accent-ink', scene.accentInk);
  root.style.setProperty('--accent-rgb', scene.accentRgb.join(', '));
  const vars = themeVarsFor(scene.keyTheme);
  for (const [name, value] of Object.entries(vars)) {
    root.style.setProperty(name, value);
  }
}
