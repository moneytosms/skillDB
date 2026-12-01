import { useStore, type PersonalInfo } from '@/src/store/useStore';
import { Field, inputClass } from './ExperienceEditor';

const FIELDS: { key: keyof PersonalInfo; label: string; type?: string; placeholder?: string; wide?: boolean }[] = [
  { key: 'name', label: 'Full name', placeholder: 'Jane Doe' },
  { key: 'summary', label: 'Headline', placeholder: 'e.g. Senior Software Engineer' },
  { key: 'email', label: 'Email', type: 'email', placeholder: 'jane@example.com' },
  { key: 'phone', label: 'Phone', type: 'tel', placeholder: '+1 555 0100' },
  { key: 'location', label: 'Location', placeholder: 'City, Country' },
  { key: 'website', label: 'Website', type: 'url', placeholder: 'https://jane.dev' },
  { key: 'linkedin', label: 'LinkedIn', type: 'url', placeholder: 'https://linkedin.com/in/jane' },
  { key: 'github', label: 'GitHub', type: 'url', placeholder: 'https://github.com/jane' },
  { key: 'leetcode', label: 'LeetCode', type: 'url', placeholder: 'https://leetcode.com/jane' },
  { key: 'codeforces', label: 'Codeforces', type: 'url', placeholder: 'https://codeforces.com/profile/jane' },
];

export function PersonalInfoEditor() {
  const info = useStore((s) => s.profile.personalInfo);
  const updatePersonalInfo = useStore((s) => s.updatePersonalInfo);

  return (
    <div className="bg-card border border-border rounded-xl shadow-sm p-4 grid gap-3 sm:grid-cols-2">
      {FIELDS.map((f) => (
        <Field key={f.key} label={f.label} focus={`personalInfo/${f.key}`}>
          <input
            type={f.type ?? 'text'}
            value={info[f.key] ?? ''}
            onChange={(e) => updatePersonalInfo({ [f.key]: e.target.value })}
            placeholder={f.placeholder}
            className={inputClass}
          />
        </Field>
      ))}
    </div>
  );
}
