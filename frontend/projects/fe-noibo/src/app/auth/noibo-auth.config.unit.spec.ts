import { describe, expect, it } from 'vitest';
import { buildNoiboAuthConfig, callbackPath, DEFAULT_AUTH_BASE_URL } from './noibo-auth.config';

function fakeDocument(baseHref: string | null, authMeta?: string): Document {
  const base = `https://noibo.localhost${baseHref ?? '/'}`;
  return {
    baseURI: base,
    querySelector: (selector: string) =>
      selector === 'meta[name="xnk-auth-base"]' && authMeta !== undefined
        ? { getAttribute: () => authMeta }
        : null,
  } as unknown as Document;
}

describe('callbackPath', () => {
  it('resolves the callback under the locale base href', () => {
    expect(callbackPath('https://noibo.localhost/vi/')).toBe('/vi/callback');
    expect(callbackPath('https://noibo.localhost/')).toBe('/callback');
  });
});

describe('buildNoiboAuthConfig', () => {
  it('targets the internal realm and the fe-noibo client with the default Keycloak host', () => {
    const config = buildNoiboAuthConfig(fakeDocument('/vi/'), 'https://noibo.localhost');
    expect(config.realm).toBe('xnk-internal');
    expect(config.clientId).toBe('fe-noibo');
    expect(config.issuer).toBe(`${DEFAULT_AUTH_BASE_URL}/realms/xnk-internal`);
    expect(config.redirectUri).toBe('https://noibo.localhost/vi/callback');
    expect(config.postLogoutRedirectUri).toBe('https://noibo.localhost/');
  });

  it('uses the Keycloak host from the deployment meta tag when present', () => {
    const config = buildNoiboAuthConfig(fakeDocument('/', 'https://auth.example.test'), 'https://noibo.example.test');
    expect(config.issuer).toBe('https://auth.example.test/realms/xnk-internal');
    expect(config.redirectUri).toBe('https://noibo.example.test/callback');
  });
});
