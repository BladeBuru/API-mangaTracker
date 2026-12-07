import { googleWebTargetOrigins } from './google-web-target-origins';

describe('googleWebTargetOrigins', () => {
  it('should return the configured web origins', () => {
    expect(
      googleWebTargetOrigins(
        'https://app.bladeburu.com, https://bladeburu.com',
        'production',
      ),
    ).toEqual(['https://app.bladeburu.com', 'https://bladeburu.com']);
  });

  it('should drop invalid entries, paths and duplicates', () => {
    expect(
      googleWebTargetOrigins(
        'https://app.bladeburu.com,,*,https://app.bladeburu.com,https://x.com/path,javascript:alert(1)',
        'production',
      ),
    ).toEqual(['https://app.bladeburu.com']);
  });

  it('should never fall back to a wildcard in production', () => {
    expect(googleWebTargetOrigins(undefined, 'production')).toEqual([]);
    expect(googleWebTargetOrigins('', 'production')).toEqual([]);
  });

  it('should allow a wildcard only in development without a list', () => {
    expect(googleWebTargetOrigins(undefined, 'development')).toEqual(['*']);
    expect(
      googleWebTargetOrigins('http://localhost:8080', 'development'),
    ).toEqual(['http://localhost:8080']);
  });
});
