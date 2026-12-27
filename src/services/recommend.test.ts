import { beforeEach, describe, expect, it, vi } from 'vitest';

const requestMock = vi.fn();

vi.mock('@tarojs/taro', () => ({
  default: {
    getEnv: () => 'WEAPP',
    ENV_TYPE: {
      WEAPP: 'WEAPP',
      ALIPAY: 'ALIPAY',
      TT: 'TT',
      WEB: 'WEB',
    },
  },
}));

vi.mock('./api', () => ({
  default: (...args: unknown[]) => requestMock(...args),
}));

import {
  buildFilterKey,
  getMealTimeName,
  getRecommendations,
  getSeasonName,
} from './recommend';

describe('recommend service', () => {
  beforeEach(() => {
    requestMock.mockReset();
    requestMock.mockResolvedValue({
      recipes: [],
      summary: 'ok',
      remaining: 999,
    });
  });

  it('builds stable filter cache keys', () => {
    expect(buildFilterKey()).toBe('all');
    expect(buildFilterKey({})).toBe('all');
    expect(buildFilterKey({ max_minutes: 20 })).toBe('min:20');
    expect(
      buildFilterKey({
        category: 'soup',
        max_minutes: 30,
        max_difficulty: 2,
      })
    ).toBe('cat:soup|min:30|diff:2');
  });

  it('maps meal time and season names', () => {
    expect(getMealTimeName('dinner')).toBe('晚餐');
    expect(getSeasonName('winter')).toBe('冬季');
  });

  it('supports preference recommendations without GPS location', async () => {
    await getRecommendations(null, 6, ['r1'], {
      category: 'vegetable_dish',
      max_minutes: 20,
    });

    expect(requestMock).toHaveBeenCalledTimes(1);
    const [url, options] = requestMock.mock.calls[0];
    expect(url).toBe('/recommend?limit=6');
    expect(options.method).toBe('POST');
    expect(options.data).toMatchObject({
      exclude_ids: ['r1'],
      category: 'vegetable_dish',
      max_minutes: 20,
    });
    expect(options.data.latitude).toBeUndefined();
    expect(options.data.longitude).toBeUndefined();
  });

  it('includes coordinates when location is provided', async () => {
    await getRecommendations({ latitude: 31.23, longitude: 121.47 }, 4);

    const [url, options] = requestMock.mock.calls[0];
    expect(url).toBe('/recommend?limit=4');
    expect(options.data).toMatchObject({
      latitude: 31.23,
      longitude: 121.47,
    });
  });
});
