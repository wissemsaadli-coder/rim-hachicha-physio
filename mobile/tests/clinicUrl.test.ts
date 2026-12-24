import { describe, expect, it } from 'vitest';
import { parseClinicUrl } from '@/lib/clinicUrl';

describe('parseClinicUrl', () => {
  it.each([
    ['cabinet-du-lac.tn', 'https://cabinet-du-lac.tn'],
    ['  HTTPS://Cabinet-du-Lac.tn/login?next=/app ', 'https://cabinet-du-lac.tn'],
    ['https://clinic.example.com:8443', 'https://clinic.example.com:8443'],
    ['192.168.1.20:4000', 'http://192.168.1.20:4000'],
    ['http://localhost:4000', 'http://localhost:4000'],
    ['172.20.0.4', 'http://172.20.0.4'],
  ])('reads %j', (input, url) => expect(parseClinicUrl(input)).toEqual({ url }));

  it.each(['', 'cabinet', 'two words.tn', 'ftp://clinic.tn', 'a..b.tn', 'clinic.tn:99999', 'https://user:pass@clinic.tn', 'javascript:alert(1)'])('refuses %j', (input) =>
    expect(parseClinicUrl(input)).toEqual({ problem: 'INVALID_ADDRESS' }),
  );

  it.each(['http://cabinet-du-lac.tn', 'http://8.8.8.8', 'http://172.32.0.1', 'http://10.0.0.1.evil.com'])('refuses %j without encryption', (input) =>
    expect(parseClinicUrl(input)).toEqual({ problem: 'HTTPS_REQUIRED' }),
  );
});
