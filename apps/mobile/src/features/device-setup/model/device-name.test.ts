import { defaultDeviceName } from './device-name';

test('uses the phone model and the support point', () => {
  expect(defaultDeviceName('Pixel 8', 'North Base')).toBe('Pixel 8 · North Base');
});

test('falls back to "Phone" without a model and caps the length', () => {
  expect(defaultDeviceName(null, 'North Base')).toBe('Phone · North Base');
  expect(defaultDeviceName('x'.repeat(120), 'P')).toHaveLength(100);
});
