import { describe, expect, it, vi } from 'vitest';

vi.mock('@tarojs/components', () => ({
  Image: 'image',
}));

import { buildIconDataUri } from './Icon';

describe('components/ui/Icon', () => {
  it('generates valid base64 SVG data URIs with requested stroke/fill color', () => {
    const uri = buildIconDataUri('heart', '#E8503A');
    expect(uri.startsWith('data:image/svg+xml;base64,')).toBe(true);
    const decoded = Buffer.from(
      uri.replace('data:image/svg+xml;base64,', ''),
      'base64'
    ).toString('utf8');
    expect(decoded).toContain('<svg');
    expect(decoded).toContain('#E8503A');
  });
});
