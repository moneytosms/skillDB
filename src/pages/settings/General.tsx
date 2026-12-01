import { useStore, type AppPreferences } from '../../store/useStore';
import { SectionHeader, SettingRow } from './SectionHeader';

const DATE_FORMATS: { value: AppPreferences['dateFormat']; example: string }[] = [
  { value: 'MMM yyyy', example: 'Mar 2024' },
  { value: 'MM/yyyy', example: '03/2024' },
  { value: 'yyyy-MM', example: '2024-03' },
];

export default function General() {
  const { preferences, updatePreferences } = useStore();
  return (
    <>
      <SectionHeader title="General" description="How skillDB addresses you and the defaults new resumes start from." />
      <div className="bg-card border border-border rounded-xl p-6 shadow-sm">
        <SettingRow label="Display name" help="Used in greetings. Leave empty to use the name from your vault." htmlFor="display-name">
          <input
            id="display-name"
            value={preferences.displayName}
            onChange={(e) => updatePreferences({ displayName: e.target.value })}
            placeholder="Your name"
            className="w-full px-3 py-2 text-sm"
          />
        </SettingRow>
        <SettingRow label="Page size" help="Default paper size for exported resumes." htmlFor="page-size">
          <select
            id="page-size"
            value={preferences.pageSize}
            onChange={(e) => updatePreferences({ pageSize: e.target.value as AppPreferences['pageSize'] })}
            className="w-full px-3 py-2 text-sm"
          >
            <option value="A4">A4 (210 × 297 mm)</option>
            <option value="Letter">US Letter (8.5 × 11 in)</option>
          </select>
        </SettingRow>
        <SettingRow label="Date format" help="How dates appear on resumes." htmlFor="date-format">
          <select
            id="date-format"
            value={preferences.dateFormat}
            onChange={(e) => updatePreferences({ dateFormat: e.target.value as AppPreferences['dateFormat'] })}
            className="w-full px-3 py-2 text-sm"
          >
            {DATE_FORMATS.map(({ value, example }) => (
              <option key={value} value={value}>{example}</option>
            ))}
          </select>
        </SettingRow>
      </div>
    </>
  );
}
