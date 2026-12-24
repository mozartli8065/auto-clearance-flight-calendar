import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { FlightDeal, FlightPayload } from '../types/flight';
import {
  DEFAULT_ALERT_THRESHOLDS,
  evaluateTargetDeal,
  filterDeals,
  INITIAL_FILTER_STATE,
} from '../utils/flightHelpers';
import { analyzeDealHolidayOverlap, getTaiwanHoliday } from '../utils/taiwanHolidays';

const sampleDeals: FlightDeal[] = [
  {
    id: 'd1',
    departDate: '2027-01-01',
    returnDate: '2027-01-05',
    days: 5,
    origin: '桃園(TPE)',
    destination: '東京',
    region: 'japan',
    airline: '酷航',
    price: 8000,
    previousPrice: 9500,
    isNew: true,
    sourceId: 'kkday_planned',
    sourceName: 'KKday 計畫機票',
    sourceUrl: 'https://example.com/1',
    note: '元旦早去晚回',
    firstSeenAt: '2026-12-24T10:00:00+08:00',
    updatedAt: '2026-12-24T15:00:00+08:00',
  },
  {
    id: 'd2',
    departDate: '2027-01-12',
    returnDate: '2027-01-15',
    days: 4,
    origin: '桃園(TPE)',
    destination: '沖繩',
    region: 'japan',
    airline: '台灣虎航',
    price: 6500,
    isNew: false,
    sourceId: 'ezfly_clearance',
    sourceName: '易飛網 清倉/計畫票',
    sourceUrl: 'https://example.com/2',
    firstSeenAt: '2026-12-20T10:00:00+08:00',
    updatedAt: '2026-12-24T15:00:00+08:00',
  },
  {
    id: 'd3',
    departDate: '2027-01-14',
    returnDate: '2027-01-21',
    days: 8,
    origin: '桃園(TPE)',
    destination: '雪梨',
    region: 'long_haul',
    airline: '中華航空',
    price: 18800,
    isNew: false,
    sourceId: 'lion_planned',
    sourceName: '雄獅旅遊 計畫機票',
    sourceUrl: 'https://example.com/3',
    firstSeenAt: '2026-12-21T10:00:00+08:00',
    updatedAt: '2026-12-24T15:00:00+08:00',
  },
];

describe('taiwanHolidays', () => {
  it('正確識別 2026–2027 關鍵台灣國定假日與連假', () => {
    expect(getTaiwanHoliday('2026-12-25')?.shortName).toBe('行憲');
    expect(getTaiwanHoliday('2027-01-01')?.shortName).toBe('元旦');
    expect(getTaiwanHoliday('2027-02-04')?.holidayGroup).toBe('春節連假');
    expect(getTaiwanHoliday('2027-02-10')?.isNationalHoliday).toBe(true);
    expect(getTaiwanHoliday('2027-02-28')?.shortName).toBe('228');
    expect(getTaiwanHoliday('2027-04-04')?.shortName).toBe('兒童節');
    expect(getTaiwanHoliday('2027-04-05')?.shortName).toBe('清明');
    expect(getTaiwanHoliday('2027-04-06')?.isNationalHoliday).toBe(true);
    expect(getTaiwanHoliday('2027-10-10')?.shortName).toBe('國慶');
  });

  it('正確分析行程是否重疊台灣連假或週末出發', () => {
    const cnyOverlap = analyzeDealHolidayOverlap('2027-02-02', '2027-02-06');
    expect(cnyOverlap.matchesHolidayOrWeekend).toBe(true);
    expect(cnyOverlap.holidayGroups).toContain('春節連假');
    expect(cnyOverlap.badgeText).toBe('卡春節連假');

    const weekday = analyzeDealHolidayOverlap('2027-01-12', '2027-01-14');
    expect(weekday.matchesHolidayOrWeekend).toBe(false);
    expect(weekday.badgeText).toBeUndefined();

    const friday = analyzeDealHolidayOverlap('2027-01-15', '2027-01-19');
    expect(friday.matchesHolidayOrWeekend).toBe(true);
    expect(friday.isWeekendDeparture).toBe(true);
    expect(friday.badgeText).toBe('週末出發');
  });
});

describe('evaluateTargetDeal', () => {
  it('航點門檻優先於區域門檻，且價格等於門檻亦視為神價', () => {
    const tokyo = evaluateTargetDeal(sampleDeals[0], DEFAULT_ALERT_THRESHOLDS);
    expect(tokyo.isTarget).toBe(true);
    expect(tokyo.matchedBy).toBe('destination');
    expect(tokyo.thresholdPrice).toBe(8000);

    // 沖繩門檻 6000 優先於日本區門檻 8500，因此 6500 不應命中
    const okinawa = evaluateTargetDeal(sampleDeals[1], DEFAULT_ALERT_THRESHOLDS);
    expect(okinawa.isTarget).toBe(false);
    expect(okinawa.matchedBy).toBe('destination');
    expect(okinawa.thresholdPrice).toBe(6000);

    // 雪梨無單獨航點門檻，退回比對 long_haul 門檻 19500
    const sydney = evaluateTargetDeal(sampleDeals[2], DEFAULT_ALERT_THRESHOLDS);
    expect(sydney.isTarget).toBe(true);
    expect(sydney.matchedBy).toBe('region');
    expect(sydney.thresholdPrice).toBe(19500);
  });
});

describe('filterDeals', () => {
  const basePrefs = {
    favoriteIds: new Set(['d2']),
    hiddenIds: new Set(['d3']),
    alertThresholds: DEFAULT_ALERT_THRESHOLDS,
  };

  it('預設隱藏清單中的項目', () => {
    const res = filterDeals(sampleDeals, INITIAL_FILTER_STATE, basePrefs);
    expect(res.map((d) => d.id)).toEqual(['d1', 'd2']);
  });

  it('支援區域、預算、天數、來源、神價、新上架/降價、卡連假、收藏與關鍵字篩選', () => {
    expect(
      filterDeals(sampleDeals, { ...INITIAL_FILTER_STATE, showHidden: true, region: 'long_haul' }, basePrefs).map(
        (d) => d.id,
      ),
    ).toEqual(['d3']);

    expect(
      filterDeals(sampleDeals, { ...INITIAL_FILTER_STATE, budgetPreset: 'custom', customMaxPrice: '7000' }, basePrefs).map(
        (d) => d.id,
      ),
    ).toEqual(['d2']);

    expect(
      filterDeals(sampleDeals, { ...INITIAL_FILTER_STATE, showHidden: true, daysFilter: 'long' }, basePrefs).map(
        (d) => d.id,
      ),
    ).toEqual(['d3']);

    expect(
      filterDeals(sampleDeals, { ...INITIAL_FILTER_STATE, sourceId: 'kkday_planned' }, basePrefs).map((d) => d.id),
    ).toEqual(['d1']);

    expect(
      filterDeals(sampleDeals, { ...INITIAL_FILTER_STATE, onlyTargetDeals: true }, basePrefs).map((d) => d.id),
    ).toEqual(['d1']);

    expect(
      filterDeals(sampleDeals, { ...INITIAL_FILTER_STATE, onlyNewOrDrop: true }, basePrefs).map((d) => d.id),
    ).toEqual(['d1']);

    expect(
      filterDeals(sampleDeals, { ...INITIAL_FILTER_STATE, onlyHolidayOrWeekend: true }, basePrefs).map((d) => d.id),
    ).toEqual(['d1']);

    expect(
      filterDeals(sampleDeals, { ...INITIAL_FILTER_STATE, onlyFavorites: true }, basePrefs).map((d) => d.id),
    ).toEqual(['d2']);

    expect(
      filterDeals(sampleDeals, { ...INITIAL_FILTER_STATE, searchQuery: '虎航' }, basePrefs).map((d) => d.id),
    ).toEqual(['d2']);
  });
});

describe('public/data/flights.json 資料一致性', () => {
  it('結構合法、所有日期在未來且來源筆數與實際一致', () => {
    const filePath = resolve(process.cwd(), 'public/data/flights.json');
    const raw = readFileSync(filePath, 'utf-8');
    const data = JSON.parse(raw) as FlightPayload;

    expect(typeof data.lastSyncedAt).toBe('string');
    expect(data.deals.length).toBeGreaterThanOrEqual(40);
    expect(data.sources.length).toBe(4);

    const ids = new Set<string>();
    const countsBySource = new Map<string, number>();

    for (const deal of data.deals) {
      expect(ids.has(deal.id)).toBe(false);
      ids.add(deal.id);
      expect(deal.departDate >= '2026-12-24').toBe(true);
      expect(deal.price).toBeGreaterThan(0);
      expect(deal.sourceUrl.startsWith('https://')).toBe(true);
      countsBySource.set(deal.sourceId, (countsBySource.get(deal.sourceId) ?? 0) + 1);
    }

    for (const src of data.sources) {
      expect(src.dealCount).toBe(countsBySource.get(src.sourceId) ?? 0);
    }
  });
});
