import { describe, expect, it } from 'vitest';
import type { ProfileData } from '../../store/useStore';
import { emptyProfile } from '../profile';
import { preselectProfile } from './preselect';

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
      bullets: [
        { id: 'b1', text: 'Designed nightly SQL reporting jobs for finance', skills: ['SQL'] },
        { id: 'b2', text: 'Built React dashboards for customer analytics', skills: ['React'] },
      ],
    },
  ],
};

describe('preselectProfile', () => {
  it('ranks the React bullet above the SQL one for a React job', () => {
    const out = preselectProfile('We are hiring a React frontend engineer', profile);
    expect(out.experience[0].bullets.map((b) => b.id)).toEqual(['b2', 'b1']);
  });

  it('returns the profile unchanged for an empty JD', () => {
    expect(preselectProfile('   ', profile)).toBe(profile);
  });

  it('keeps personal info and education as they are', () => {
    const out = preselectProfile('React engineer', profile);
    expect(out.personalInfo).toEqual(profile.personalInfo);
    expect(out.education).toEqual(profile.education);
  });
});
