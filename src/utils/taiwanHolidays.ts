import { addDays, format } from 'date-fns';

export interface TaiwanHoliday {
  date: string; // YYYY-MM-DD
  name: string; // 完整假日名稱
  shortName: string; // 月曆角落顯示簡稱
  isNationalHoliday: boolean; // 是否為國定假日或補假（非單純週末）
  isLongWeekend: boolean; // 是否屬於 3 天以上連假
  holidayGroup?: string; // 連假群組名稱（如 '春節連假'、'元旦連假'）
}

/**
 * 2026 (民國115年) – 2027 (民國116年) 行政院人事行政總處核定台灣國定假日與連假資料表
 * 含新修法增訂之小年夜、全民勞動節、教師節、臺灣光復節、行憲紀念日。
 */
const HOLIDAY_ENTRIES: TaiwanHoliday[] = [
  // ==================== 2026 年（115年） ====================
  // 元旦
  {
    date: '2026-01-01',
    name: '開國紀念日（元旦）',
    shortName: '元旦',
    isNationalHoliday: true,
    isLongWeekend: false,
    holidayGroup: '元旦',
  },

  // 農曆春節 9 天連假（2/14 ~ 2/22）
  {
    date: '2026-02-14',
    name: '農曆春節連假（週末）',
    shortName: '春節連假',
    isNationalHoliday: false,
    isLongWeekend: true,
    holidayGroup: '春節連假',
  },
  {
    date: '2026-02-15',
    name: '小年夜',
    shortName: '小年夜',
    isNationalHoliday: true,
    isLongWeekend: true,
    holidayGroup: '春節連假',
  },
  {
    date: '2026-02-16',
    name: '農曆除夕',
    shortName: '除夕',
    isNationalHoliday: true,
    isLongWeekend: true,
    holidayGroup: '春節連假',
  },
  {
    date: '2026-02-17',
    name: '春節初一',
    shortName: '初一',
    isNationalHoliday: true,
    isLongWeekend: true,
    holidayGroup: '春節連假',
  },
  {
    date: '2026-02-18',
    name: '春節初二',
    shortName: '初二',
    isNationalHoliday: true,
    isLongWeekend: true,
    holidayGroup: '春節連假',
  },
  {
    date: '2026-02-19',
    name: '春節初三',
    shortName: '初三',
    isNationalHoliday: true,
    isLongWeekend: true,
    holidayGroup: '春節連假',
  },
  {
    date: '2026-02-20',
    name: '春節補假（補 2/15）',
    shortName: '春節補假',
    isNationalHoliday: true,
    isLongWeekend: true,
    holidayGroup: '春節連假',
  },
  {
    date: '2026-02-21',
    name: '農曆春節連假（週末）',
    shortName: '春節連假',
    isNationalHoliday: false,
    isLongWeekend: true,
    holidayGroup: '春節連假',
  },
  {
    date: '2026-02-22',
    name: '農曆春節連假（週末）',
    shortName: '春節連假',
    isNationalHoliday: false,
    isLongWeekend: true,
    holidayGroup: '春節連假',
  },

  // 228 和平紀念日 3 天連假（2/27 ~ 3/1）
  {
    date: '2026-02-27',
    name: '和平紀念日補假',
    shortName: '228補假',
    isNationalHoliday: true,
    isLongWeekend: true,
    holidayGroup: '228連假',
  },
  {
    date: '2026-02-28',
    name: '和平紀念日（228）',
    shortName: '228',
    isNationalHoliday: true,
    isLongWeekend: true,
    holidayGroup: '228連假',
  },
  {
    date: '2026-03-01',
    name: '和平紀念日連假（週日）',
    shortName: '228連假',
    isNationalHoliday: false,
    isLongWeekend: true,
    holidayGroup: '228連假',
  },

  // 兒童節及清明節 4 天連假（4/3 ~ 4/6）
  {
    date: '2026-04-03',
    name: '兒童節補假',
    shortName: '兒童補假',
    isNationalHoliday: true,
    isLongWeekend: true,
    holidayGroup: '清明連假',
  },
  {
    date: '2026-04-04',
    name: '兒童節',
    shortName: '兒童節',
    isNationalHoliday: true,
    isLongWeekend: true,
    holidayGroup: '清明連假',
  },
  {
    date: '2026-04-05',
    name: '民族掃墓節（清明節）',
    shortName: '清明',
    isNationalHoliday: true,
    isLongWeekend: true,
    holidayGroup: '清明連假',
  },
  {
    date: '2026-04-06',
    name: '清明節補假',
    shortName: '清明補假',
    isNationalHoliday: true,
    isLongWeekend: true,
    holidayGroup: '清明連假',
  },

  // 勞動節 3 天連假（5/1 ~ 5/3）
  {
    date: '2026-05-01',
    name: '勞動節',
    shortName: '勞動節',
    isNationalHoliday: true,
    isLongWeekend: true,
    holidayGroup: '勞動連假',
  },
  {
    date: '2026-05-02',
    name: '勞動節連假（週六）',
    shortName: '勞動連假',
    isNationalHoliday: false,
    isLongWeekend: true,
    holidayGroup: '勞動連假',
  },
  {
    date: '2026-05-03',
    name: '勞動節連假（週日）',
    shortName: '勞動連假',
    isNationalHoliday: false,
    isLongWeekend: true,
    holidayGroup: '勞動連假',
  },

  // 端午節 3 天連假（6/19 ~ 6/21）
  {
    date: '2026-06-19',
    name: '端午節',
    shortName: '端午',
    isNationalHoliday: true,
    isLongWeekend: true,
    holidayGroup: '端午連假',
  },
  {
    date: '2026-06-20',
    name: '端午連假（週六）',
    shortName: '端午連假',
    isNationalHoliday: false,
    isLongWeekend: true,
    holidayGroup: '端午連假',
  },
  {
    date: '2026-06-21',
    name: '端午連假（週日）',
    shortName: '端午連假',
    isNationalHoliday: false,
    isLongWeekend: true,
    holidayGroup: '端午連假',
  },

  // 中秋節暨教師節 4 天連假（9/25 ~ 9/28）
  {
    date: '2026-09-25',
    name: '中秋節',
    shortName: '中秋',
    isNationalHoliday: true,
    isLongWeekend: true,
    holidayGroup: '中秋教師連假',
  },
  {
    date: '2026-09-26',
    name: '中秋教師連假（週六）',
    shortName: '中秋連假',
    isNationalHoliday: false,
    isLongWeekend: true,
    holidayGroup: '中秋教師連假',
  },
  {
    date: '2026-09-27',
    name: '中秋教師連假（週日）',
    shortName: '教師連假',
    isNationalHoliday: false,
    isLongWeekend: true,
    holidayGroup: '中秋教師連假',
  },
  {
    date: '2026-09-28',
    name: '教師節',
    shortName: '教師節',
    isNationalHoliday: true,
    isLongWeekend: true,
    holidayGroup: '中秋教師連假',
  },

  // 國慶日 3 天連假（10/9 ~ 10/11）
  {
    date: '2026-10-09',
    name: '國慶日補假',
    shortName: '國慶補假',
    isNationalHoliday: true,
    isLongWeekend: true,
    holidayGroup: '國慶連假',
  },
  {
    date: '2026-10-10',
    name: '國慶日',
    shortName: '國慶',
    isNationalHoliday: true,
    isLongWeekend: true,
    holidayGroup: '國慶連假',
  },
  {
    date: '2026-10-11',
    name: '國慶連假（週日）',
    shortName: '國慶連假',
    isNationalHoliday: false,
    isLongWeekend: true,
    holidayGroup: '國慶連假',
  },

  // 臺灣光復節 3 天連假（10/24 ~ 10/26）
  {
    date: '2026-10-24',
    name: '光復節連假（週六）',
    shortName: '光復連假',
    isNationalHoliday: false,
    isLongWeekend: true,
    holidayGroup: '光復連假',
  },
  {
    date: '2026-10-25',
    name: '臺灣光復暨金門古寧頭大捷紀念日',
    shortName: '光復節',
    isNationalHoliday: true,
    isLongWeekend: true,
    holidayGroup: '光復連假',
  },
  {
    date: '2026-10-26',
    name: '臺灣光復節補假',
    shortName: '光復補假',
    isNationalHoliday: true,
    isLongWeekend: true,
    holidayGroup: '光復連假',
  },

  // 行憲紀念日 3 天連假（12/25 ~ 12/27）
  {
    date: '2026-12-25',
    name: '行憲紀念日（3天連假）',
    shortName: '行憲',
    isNationalHoliday: true,
    isLongWeekend: true,
    holidayGroup: '行憲連假',
  },
  {
    date: '2026-12-26',
    name: '行憲紀念日連假（週六）',
    shortName: '行憲連假',
    isNationalHoliday: false,
    isLongWeekend: true,
    holidayGroup: '行憲連假',
  },
  {
    date: '2026-12-27',
    name: '行憲紀念日連假（週日）',
    shortName: '行憲連假',
    isNationalHoliday: false,
    isLongWeekend: true,
    holidayGroup: '行憲連假',
  },

  // ==================== 2027 年（116年） ====================
  // 元旦 3 天連假（1/1 ~ 1/3）
  {
    date: '2027-01-01',
    name: '開國紀念日／元旦（3天連假）',
    shortName: '元旦',
    isNationalHoliday: true,
    isLongWeekend: true,
    holidayGroup: '元旦連假',
  },
  {
    date: '2027-01-02',
    name: '元旦連假（週六）',
    shortName: '元旦連假',
    isNationalHoliday: false,
    isLongWeekend: true,
    holidayGroup: '元旦連假',
  },
  {
    date: '2027-01-03',
    name: '元旦連假（週日）',
    shortName: '元旦連假',
    isNationalHoliday: false,
    isLongWeekend: true,
    holidayGroup: '元旦連假',
  },

  // 農曆春節 7 天連假（2/4 ~ 2/10）
  {
    date: '2027-02-04',
    name: '小年夜（春節 7 天連假）',
    shortName: '小年夜',
    isNationalHoliday: true,
    isLongWeekend: true,
    holidayGroup: '春節連假',
  },
  {
    date: '2027-02-05',
    name: '農曆除夕',
    shortName: '除夕',
    isNationalHoliday: true,
    isLongWeekend: true,
    holidayGroup: '春節連假',
  },
  {
    date: '2027-02-06',
    name: '春節初一',
    shortName: '初一',
    isNationalHoliday: true,
    isLongWeekend: true,
    holidayGroup: '春節連假',
  },
  {
    date: '2027-02-07',
    name: '春節初二',
    shortName: '初二',
    isNationalHoliday: true,
    isLongWeekend: true,
    holidayGroup: '春節連假',
  },
  {
    date: '2027-02-08',
    name: '春節初三',
    shortName: '初三',
    isNationalHoliday: true,
    isLongWeekend: true,
    holidayGroup: '春節連假',
  },
  {
    date: '2027-02-09',
    name: '春節補假（補初一）',
    shortName: '春節補假',
    isNationalHoliday: true,
    isLongWeekend: true,
    holidayGroup: '春節連假',
  },
  {
    date: '2027-02-10',
    name: '春節補假（補初二）',
    shortName: '春節補假',
    isNationalHoliday: true,
    isLongWeekend: true,
    holidayGroup: '春節連假',
  },

  // 228 和平紀念日 3 天連假（2/27 ~ 3/1）
  {
    date: '2027-02-27',
    name: '和平紀念日連假（週六）',
    shortName: '228連假',
    isNationalHoliday: false,
    isLongWeekend: true,
    holidayGroup: '228連假',
  },
  {
    date: '2027-02-28',
    name: '和平紀念日（228，3天連假）',
    shortName: '228',
    isNationalHoliday: true,
    isLongWeekend: true,
    holidayGroup: '228連假',
  },
  {
    date: '2027-03-01',
    name: '和平紀念日補假',
    shortName: '228補假',
    isNationalHoliday: true,
    isLongWeekend: true,
    holidayGroup: '228連假',
  },

  // 兒童節及清明節 4 天連假（4/3 ~ 4/6）
  {
    date: '2027-04-03',
    name: '清明連假（週六）',
    shortName: '清明連假',
    isNationalHoliday: false,
    isLongWeekend: true,
    holidayGroup: '清明連假',
  },
  {
    date: '2027-04-04',
    name: '兒童節',
    shortName: '兒童節',
    isNationalHoliday: true,
    isLongWeekend: true,
    holidayGroup: '清明連假',
  },
  {
    date: '2027-04-05',
    name: '民族掃墓節（清明節）',
    shortName: '清明',
    isNationalHoliday: true,
    isLongWeekend: true,
    holidayGroup: '清明連假',
  },
  {
    date: '2027-04-06',
    name: '兒童節／清明補假',
    shortName: '清明補假',
    isNationalHoliday: true,
    isLongWeekend: true,
    holidayGroup: '清明連假',
  },

  // 勞動節 3 天連假（4/30 ~ 5/2）
  {
    date: '2027-04-30',
    name: '勞動節補假（3天連假）',
    shortName: '勞動補假',
    isNationalHoliday: true,
    isLongWeekend: true,
    holidayGroup: '勞動連假',
  },
  {
    date: '2027-05-01',
    name: '勞動節',
    shortName: '勞動節',
    isNationalHoliday: true,
    isLongWeekend: true,
    holidayGroup: '勞動連假',
  },
  {
    date: '2027-05-02',
    name: '勞動節連假（週日）',
    shortName: '勞動連假',
    isNationalHoliday: false,
    isLongWeekend: true,
    holidayGroup: '勞動連假',
  },

  // 端午節（單日）
  {
    date: '2027-06-09',
    name: '端午節（放假1日）',
    shortName: '端午',
    isNationalHoliday: true,
    isLongWeekend: false,
    holidayGroup: '端午',
  },

  // 中秋節（單日）
  {
    date: '2027-09-15',
    name: '中秋節（放假1日）',
    shortName: '中秋',
    isNationalHoliday: true,
    isLongWeekend: false,
    holidayGroup: '中秋',
  },

  // 教師節（單日）
  {
    date: '2027-09-28',
    name: '教師節（放假1日）',
    shortName: '教師節',
    isNationalHoliday: true,
    isLongWeekend: false,
    holidayGroup: '教師節',
  },

  // 國慶日 3 天連假（10/9 ~ 10/11）
  {
    date: '2027-10-09',
    name: '國慶連假（週六）',
    shortName: '國慶連假',
    isNationalHoliday: false,
    isLongWeekend: true,
    holidayGroup: '國慶連假',
  },
  {
    date: '2027-10-10',
    name: '國慶日',
    shortName: '國慶',
    isNationalHoliday: true,
    isLongWeekend: true,
    holidayGroup: '國慶連假',
  },
  {
    date: '2027-10-11',
    name: '國慶日補假',
    shortName: '國慶補假',
    isNationalHoliday: true,
    isLongWeekend: true,
    holidayGroup: '國慶連假',
  },

  // 臺灣光復節 3 天連假（10/23 ~ 10/25）
  {
    date: '2027-10-23',
    name: '光復節連假（週六）',
    shortName: '光復連假',
    isNationalHoliday: false,
    isLongWeekend: true,
    holidayGroup: '光復連假',
  },
  {
    date: '2027-10-24',
    name: '光復節連假（週日）',
    shortName: '光復連假',
    isNationalHoliday: false,
    isLongWeekend: true,
    holidayGroup: '光復連假',
  },
  {
    date: '2027-10-25',
    name: '臺灣光復暨金門古寧頭大捷紀念日',
    shortName: '光復節',
    isNationalHoliday: true,
    isLongWeekend: true,
    holidayGroup: '光復連假',
  },

  // 行憲紀念日 3 天連假（12/24 ~ 12/26）
  {
    date: '2027-12-24',
    name: '行憲紀念日補假（3天連假）',
    shortName: '行憲補假',
    isNationalHoliday: true,
    isLongWeekend: true,
    holidayGroup: '行憲連假',
  },
  {
    date: '2027-12-25',
    name: '行憲紀念日',
    shortName: '行憲',
    isNationalHoliday: true,
    isLongWeekend: true,
    holidayGroup: '行憲連假',
  },
  {
    date: '2027-12-26',
    name: '行憲紀念日連假（週日）',
    shortName: '行憲連假',
    isNationalHoliday: false,
    isLongWeekend: true,
    holidayGroup: '行憲連假',
  },
];

export const TAIWAN_HOLIDAY_MAP: Record<string, TaiwanHoliday> = Object.fromEntries(
  HOLIDAY_ENTRIES.map((entry) => [entry.date, entry]),
);

/**
 * 以本地時區解析 YYYY-MM-DD，避免 JS new Date('YYYY-MM-DD') 的 UTC 偏移問題
 */
export function parseLocalDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function getTaiwanHoliday(dateStr: string): TaiwanHoliday | undefined {
  return TAIWAN_HOLIDAY_MAP[dateStr];
}

export function isTaiwanHolidayOrWeekend(dateStr: string): boolean {
  if (TAIWAN_HOLIDAY_MAP[dateStr]) return true;
  const day = parseLocalDate(dateStr).getDay();
  return day === 0 || day === 6;
}

export interface HolidayOverlapResult {
  matchesHolidayOrWeekend: boolean;
  holidayGroups: string[];
  isWeekendDeparture: boolean;
  badgeText?: string;
}

/**
 * 判斷一筆機票的行程區間是否卡到台灣國定假日／連假，或於週五～週日出發
 */
export function analyzeDealHolidayOverlap(
  departDate: string,
  returnDate?: string,
  days?: number,
): HolidayOverlapResult {
  const start = parseLocalDate(departDate);
  const startDow = start.getDay();
  const isWeekendDeparture = startDow === 5 || startDow === 6 || startDow === 0;

  let end = start;
  if (returnDate) {
    end = parseLocalDate(returnDate);
  } else if (days && days > 1) {
    end = addDays(start, days - 1);
  }

  const holidayGroupsSet = new Set<string>();
  let cursor = start;
  let guard = 0;
  while (cursor <= end && guard < 30) {
    const key = format(cursor, 'yyyy-MM-dd');
    const holiday = TAIWAN_HOLIDAY_MAP[key];
    if (holiday) {
      holidayGroupsSet.add(holiday.holidayGroup ?? holiday.shortName);
    }
    cursor = addDays(cursor, 1);
    guard += 1;
  }

  const holidayGroups = Array.from(holidayGroupsSet);
  const matchesHolidayOrWeekend = holidayGroups.length > 0 || isWeekendDeparture;

  let badgeText: string | undefined;
  if (holidayGroups.length > 0) {
    badgeText = `卡${holidayGroups[0]}`;
  } else if (isWeekendDeparture) {
    badgeText = '週末出發';
  }

  return {
    matchesHolidayOrWeekend,
    holidayGroups,
    isWeekendDeparture,
    badgeText,
  };
}
