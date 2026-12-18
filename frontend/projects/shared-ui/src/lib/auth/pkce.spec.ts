import { describe, expect, it } from 'vitest';
import { codeChallengeS256, generateCodeVerifier } from './pkce';

describe('PKCE', () => {
  it('khớp vector RFC 7636, phụ lục B (S256)', async () => {
    const verifier = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk';
    expect(await codeChallengeS256(verifier)).toBe('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
  });

  it('sinh verifier dài 64 ký tự thuộc bộ ký tự không dành riêng', () => {
    const v = generateCodeVerifier();
    expect(v).toHaveLength(64);
    expect(v).toMatch(/^[A-Za-z0-9\-._~]+$/);
    expect(generateCodeVerifier()).not.toBe(v);
  });
});
