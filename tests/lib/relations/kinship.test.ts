import { describe, expect, test } from 'bun:test';
import { demoKinship as kinship } from '@/components/landing/utils/demo-family';
import { PEOPLE } from '@/components/landing/utils/family-data';

describe('Indian kinship read from "you"', () => {
  const from = (id: string) => kinship('you', id).label;

  test('names parents and grandparents by side', () => {
    expect(from('meera')).toBe('Maa');
    expect(from('arun')).toBe('Papa');
    // Father's parents are dada/dadi; mother's are nana/nani. English collapses all four.
    expect(from('shanti')).toBe('Dadi');
    expect(from('mohan')).toBe('Dada');
    expect(from('kamla')).toBe('Nani');
    expect(from('hari')).toBe('Nana');
  });

  test('distinguishes an elder brother from a younger one', () => {
    // Rohan is born 1987, you in 1990, so he is bhaiya rather than bhai.
    expect(from('rohan')).toBe('Bhaiya');
  });

  test('names each aunt and uncle for their exact position', () => {
    // Vikram is Arun's elder brother, so tau. A younger brother would be chacha.
    expect(from('vikram')).toBe('Tau');
    expect(from('rekha')).toBe('Mausi');
  });

  test('names cousins for the aunt or uncle they come through', () => {
    expect(from('priya')).toBe('Mauseri behen');
    expect(from('anita')).toBe('Tauzad behen');
  });

  test('a cousin sister’s son is a bhanja', () => {
    // A mausi's daughter is a sister, so her son is a bhanja. The gloss describes the route
    // rather than reaching for an English bucket.
    expect(from('kabir')).toBe('Bhanja');
    expect(kinship('you', 'kabir').gloss).toBe('sister’s son');
  });

  test('spells the route in the same vocabulary', () => {
    expect(kinship('you', 'kabir').path).toEqual(['You', 'Maa', 'Didi', 'Beti', 'Beta']);
    expect(kinship('you', 'anita').path).toEqual(['You', 'Papa', 'Bhaiya', 'Beti']);
  });

  test('the hop chain and the id route stay the same length', () => {
    for (const person of PEOPLE) {
      const { path, via } = kinship('you', person.id);
      if (path.length === 0) continue;
      expect(path).toHaveLength(via.length);
    }
  });
});

describe('the same tree read from Priya', () => {
  const from = (id: string) => kinship('priya', id).label;

  test('every term re-reads around the new focus', () => {
    expect(from('rekha')).toBe('Maa');
    expect(from('meera')).toBe('Mausi');
    expect(from('kabir')).toBe('Beta');
    expect(from('kamla')).toBe('Nani');
  });

  test('says "related" rather than inventing a word it does not have', () => {
    // Priya reaches Anita only through her mausi's husband's brother. Indian kinship has no
    // single term for that, and neither does English, so the engine declines to invent one
    // and leans on the route instead.
    expect(from('anita')).toBe('Related');
    expect(kinship('priya', 'anita').path.length).toBeGreaterThan(3);
    expect(from('vikram')).toBe('Related');
  });

  test('the focus itself is not given a relationship', () => {
    expect(from('priya')).toBe('Aap');
  });
});

describe('engine invariants', () => {
  test('reads downward as well as upward', () => {
    expect(kinship('meera', 'you').label).toBe('Santaan');
    expect(kinship('meera', 'rohan').label).toBe('Beta');
    expect(kinship('kamla', 'you').label).toBe('Nawasa');
    expect(kinship('shanti', 'you').label).toBe('Pota');
  });

  test('names spouses', () => {
    expect(kinship('meera', 'arun').label).toBe('Pati');
    expect(kinship('arun', 'meera').label).toBe('Patni');
  });

  test('falls back to neutral wording when a sex is not recorded', () => {
    // "You" has no sex on file, so nothing about you is ever gendered by guesswork.
    expect(kinship('meera', 'you').label).toBe('Santaan');
    expect(kinship('rohan', 'you').label).toBe('Bhai-behen');
  });

  test('every term carries a plain-English gloss', () => {
    for (const focus of PEOPLE) {
      for (const target of PEOPLE) {
        const { label, gloss } = kinship(focus.id, target.id);
        expect(label.length).toBeGreaterThan(0);
        expect(gloss.length).toBeGreaterThan(0);
      }
    }
  });

  test('an unknown id does not crash the reader', () => {
    expect(kinship('you', 'nobody').label).toBe('Unknown');
  });
});
