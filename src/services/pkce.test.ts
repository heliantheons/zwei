import { describe, expect, it } from 'vitest';
import {
  generateCodeChallengeS256,
  generateCodeVerifier,
  generateState,
} from './pkce';

describe('services/pkce', () => {
  it('matches RFC 7636 Appendix B S256 test vector', () => {
    const verifier = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk';
    const expectedChallenge = 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM';
    expect(generateCodeChallengeS256(verifier)).toBe(expectedChallenge);
  });

  it('generates valid verifier and state lengths without illegal characters', () => {
    const verifier = generateCodeVerifier(64);
    expect(verifier).toHaveLength(64);
    expect(verifier).toMatch(/^[A-Za-z0-9\-._~]+$/);

    const state = generateState(32);
    expect(state).toHaveLength(32);
    expect(state).toMatch(/^[A-Za-z0-9]+$/);
  });
});
