export type PeriodId = 'lateNight' | 'dawn' | 'morning' | 'afternoon' | 'dusk' | 'evening';

export interface PeriodDef {
  id: PeriodId;
  /** 时段名称，如 黄昏 */
  name: string;
  /** 对应的一句氛围短句 */
  phrase: string;
  /** 起始小时（含） */
  start: number;
  /** 结束小时（不含），最晚 24 */
  end: number;
}

/** 一天里的六段时光，按时间顺序排列 */
export const PERIODS: PeriodDef[] = [
  { id: 'lateNight', name: '凌晨', phrase: '夜色安静，琴声替你亮着一盏灯', start: 0, end: 5 },
  { id: 'dawn', name: '清晨', phrase: '天光初醒，弹一首给清晨', start: 5, end: 8 },
  { id: 'morning', name: '上午', phrase: '风很轻，把音符放进云里', start: 8, end: 12 },
  { id: 'afternoon', name: '下午', phrase: '阳光正好，慢慢弹', start: 12, end: 17 },
  { id: 'dusk', name: '黄昏', phrase: '把落日，弹成一首温柔的歌', start: 17, end: 20 },
  { id: 'evening', name: '晚上', phrase: '星河落进琴键，晚安还早', start: 20, end: 24 },
];

export function getPeriodForMinutes(minutesOfDay: number): PeriodDef {
  const m = ((Math.floor(minutesOfDay) % 1440) + 1440) % 1440;
  const hour = m / 60;
  return PERIODS.find((p) => hour >= p.start && hour < p.end) ?? PERIODS[0];
}

export function getMinutesOfDay(date: Date): number {
  return date.getHours() * 60 + date.getMinutes() + date.getSeconds() / 60;
}

/** 格式化为 24 小时制 HH:MM */
export function formatClock(minutesOfDay: number): string {
  const total = ((Math.round(minutesOfDay) % 1440) + 1440) % 1440;
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * 支持 ?time=HH:MM 预览任意时段的背景（不写入设置，也不影响真实时间）。
 * 非法输入返回 null。
 */
export function parseTimeParam(value: string | null | undefined): number | null {
  if (!value) return null;
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}
