import { PROVIDER_MODELS, useStore, type AppPreferences } from '../../store/useStore';
import { SectionHeader, SettingRow } from './SectionHeader';
import { PROVIDER_IDS, PROVIDERS } from '../../lib/ai/providers';

// shortcut: interim provider/model picker from old Settings page, replaced by Model Selector in #16
export default function Models() {
  const { preferences, updatePreferences } = useStore();

  const handleProviderChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newProvider = e.target.value as AppPreferences['aiProvider'];
    updatePreferences({ aiProvider: newProvider, aiModel: PROVIDER_MODELS[newProvider][0] ?? '' });
  };

  return (
    <>
      <SectionHeader title="Models" description="The provider and model used to tailor resumes and run the coach." />
      <div className="bg-card border border-border rounded-xl p-6 shadow-sm">
        <SettingRow label="Provider" help="Needs a key in Providers & Keys." htmlFor="ai-provider">
          <select id="ai-provider" value={preferences.aiProvider} onChange={handleProviderChange} className="w-full px-3 py-2 text-sm">
            {PROVIDER_IDS.map((id) => (
              <option key={id} value={id}>{PROVIDERS[id].name}</option>
            ))}
          </select>
        </SettingRow>
        <SettingRow label="Model" help="Pick a suggestion or type any model ID the provider offers." htmlFor="ai-model">
          <input
            id="ai-model"
            list="ai-model-options"
            value={preferences.aiModel}
            onChange={(e) => updatePreferences({ aiModel: e.target.value })}
            placeholder="Model ID"
            className="w-full px-3 py-2 text-sm"
          />
          <datalist id="ai-model-options">
            {PROVIDER_MODELS[preferences.aiProvider]?.map((model) => <option key={model} value={model} />)}
          </datalist>
        </SettingRow>
      </div>
    </>
  );
}
