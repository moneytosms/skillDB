import { describe, expect, it } from 'vitest';
import type { ProfileData } from '../../store/useStore';
import { emptyProfile } from '../profile';
import { matchSkills, segmentTerms } from './keywords';

const withSkills = (items: string[]): ProfileData => ({
  ...emptyProfile(),
  skills: [{ id: 's1', category: 'Tools', items }],
});

describe('matchSkills', () => {
  it('splits the JD skills into matched and missing', () => {
    const jd = 'We need React, Kubernetes and PostgreSQL experience.';
    const profile = withSkills(['React', 'Postgres']);
    const { matched, missing } = matchSkills(jd, profile);
    expect(matched).toEqual(['postgresql', 'react']);
    expect(missing).toEqual(['kubernetes']);
  });

  it('finds skills written only in bullet text', () => {
    const profile: ProfileData = {
      ...emptyProfile(),
      experience: [
        {
          id: 'e1',
          company: 'Acme',
          role: 'Engineer',
          startDate: '',
          endDate: '',
          current: true,
          bullets: [{ id: 'b1', text: 'Shipped a dashboard in Python and Docker', skills: [] }],
        },
      ],
    };
    expect(matchSkills('Python and Docker, plus Rust', profile)).toEqual({ matched: ['docker', 'python'], missing: ['rust'] });
  });

  it('is case-insensitive and synonym-aware', () => {
    const profile = withSkills(['k8s']);
    expect(matchSkills('Operate Kubernetes clusters', profile).matched).toEqual(['kubernetes']);
  });

  it('returns nothing for an empty JD', () => {
    expect(matchSkills('', withSkills(['React']))).toEqual({ matched: [], missing: [] });
  });
});

describe('segmentTerms', () => {
  it('returns the text unchanged when there are no terms', () => {
    expect(segmentTerms('plain words', [])).toEqual([{ text: 'plain words' }]);
  });

  it('wraps whole-word matches, including synonyms', () => {
    expect(segmentTerms('Owns k8s and Docker.', ['kubernetes', 'docker'])).toEqual([
      { text: 'Owns ' },
      { text: 'k8s', term: 'kubernetes' },
      { text: ' and ' },
      { text: 'Docker', term: 'docker' },
      { text: '.' },
    ]);
  });

  it('does not match inside longer words', () => {
    expect(segmentTerms('Javascripting things', ['javascript'])).toEqual([{ text: 'Javascripting things' }]);
  });

  it('skips lowercase uses of case-sensitive skills', () => {
    expect(segmentTerms('go far', ['go'])).toEqual([{ text: 'go far' }]);
    expect(segmentTerms('Written in Go', ['go'])).toEqual([{ text: 'Written in ' }, { text: 'Go', term: 'go' }]);
  });
});
