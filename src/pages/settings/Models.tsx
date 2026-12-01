import { PROVIDER_MODELS, useStore, type AppPreferences } from '../../store/useStore';
import { SectionHeader, SettingRow } from './SectionHeader';

// shortcut: interim provider/model picker from old Settings page, replaced by Model Selector in #16
export default function Models() {
  const { preferences, updatePreferences } = useStore();

  const handleProviderChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newProvider = e.target.value as AppPreferences['aiProvider'];
    updatePreferences({ aiProvider: newProvider, aiModel: PROVIDER_MODELS[newProvider][0] });
  };

  return (
    <>
      <SectionHeader title="Models" description="The provider and model used to tailor resumes and run the coach." />
      <div className="bg-card border border-border rounded-xl p-6 shadow-sm">
        <SettingRow label="Provider" help="Needs a key in Providers & Keys." htmlFor="ai-provider">
          <select id="ai-provider" value={preferences.aiProvider} onChange={handleProviderChange} className="w-full px-3 py-2 text-sm">
            <option value="gemini">Google Gemini</option>
            <option value="openai">OpenAI</option>
            <option value="anthropic">Anthropic</option>
            <option value="groq">Groq (Llama)</option>
          </select>
        </SettingRow>
        <SettingRow label="Model" htmlFor="ai-model">
          <select
            id="ai-model"
            value={preferences.aiModel || PROVIDER_MODELS[preferences.aiProvider]?.[0]}
            onChange={(e) => updatePreferences({ aiModel: e.target.value })}
            className="w-full px-3 py-2 text-sm"
          >
            {PROVIDER_MODELS[preferences.aiProvider]?.map((model) => (
              <option key={model} value={model}>{model}</option>
            ))}
          </select>
        </SettingRow>
      </div>
    </>
  );
}
