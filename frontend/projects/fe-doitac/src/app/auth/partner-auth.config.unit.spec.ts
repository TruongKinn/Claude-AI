import { describe, expect, it } from 'vitest';
import { buildPartnerAuthConfig, partnerCallbackPath } from './partner-auth.config';

function docWith(html: string): Document {
  return new DOMParser().parseFromString(html, 'text/html');
}

describe('partnerCallbackPath', () => {
  it('resolves the callback under the locale base href', () => {
    expect(partnerCallbackPath('https://doitac.localhost/en/')).toBe('/en/callback');
    expect(partnerCallbackPath('https://doitac.localhost/')).toBe('/callback');
  });
});

describe('buildPartnerAuthConfig', () => {
  it('uses the xnk-partner realm, fe-doitac client, PKCE-ready scope and English UI', () => {
    const doc = docWith('<html><head><base href="https://doitac.localhost/en/"></head></html>');
    const config = buildPartnerAuthConfig(doc, 'https://doitac.localhost');
    expect(config.realm).toBe('xnk-partner');
    expect(config.clientId).toBe('fe-doitac');
    expect(config.issuer).toBe('https://auth.localhost/realms/xnk-partner');
    expect(config.redirectUri).toBe('https://doitac.localhost/en/callback');
    expect(config.postLogoutRedirectUri).toBe('https://doitac.localhost/');
    expect(config.uiLocales).toBe('en');
  });

  it('reads the auth base from the xnk-auth-base meta tag', () => {
    const doc = docWith(
      '<html><head><base href="/"><meta name="xnk-auth-base" content="https://auth.example/"></head></html>',
    );
    const config = buildPartnerAuthConfig(doc, 'https://doitac.example');
    expect(config.issuer).toBe('https://auth.example/realms/xnk-partner');
  });
});
