import { version } from '../../../package.json';
import { SectionHeader, SettingRow } from './SectionHeader';

export default function About() {
  return (
    <>
      <SectionHeader title="About" description="skillDB is a local-first resume builder. Your data lives in this browser; nothing is sent anywhere except the AI provider you choose." />
      <div className="bg-card border border-border rounded-xl p-6 shadow-sm">
        <SettingRow label="Version">
          <span className="font-mono text-sm">{version}</span>
        </SettingRow>
        <SettingRow label="Source code" help="Changelog, issues and licenses.">
          <a href="https://github.com/moneytosms/skillDB" target="_blank" rel="noreferrer" className="text-sm font-medium underline underline-offset-4">
            github.com/moneytosms/skillDB
          </a>
        </SettingRow>
      </div>
    </>
  );
}
