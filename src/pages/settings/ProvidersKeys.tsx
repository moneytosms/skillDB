import { useState } from 'react';
import { Eye, EyeOff, Plus, Save, Trash2 } from 'lucide-react';
import { v4 as uuidv4 } from 'uuid';
import { toast } from 'sonner';
import { useStore, type ApiKeyItem } from '../../store/useStore';
import { SectionHeader } from './SectionHeader';
import { NimCard, ProviderSetup } from './ProviderSetup';
import { PROVIDER_IDS, PROVIDERS, providerDef, type ProviderId } from '../../lib/ai/providers';

// shortcut: interim key editor moved from old Settings page, replaced by provider cards in #15
const migrateToStructured = (apiKeysParam: any) => {
  const defaultKeys: any = {};
  for (const key of PROVIDER_IDS) {
      const val = apiKeysParam[key];
      defaultKeys[key] = [];
      if (typeof val === 'string') {
        defaultKeys[key] = val.split(',').map(k => k.trim()).filter(k => k.length > 0).map(k => ({ id: uuidv4(), name: 'Legacy Key', key: k }));
      } else if (Array.isArray(val)) {
        defaultKeys[key] = val;
      }
  }
  return defaultKeys;
};

export default function ProvidersKeys() {
  const { apiKeys, updateApiKeys } = useStore();
  const [keysState, setKeysState] = useState<Record<string, ApiKeyItem[]>>(migrateToStructured(apiKeys));
  const [activeProvider, setActiveProvider] = useState<string>('gemini');
  const [visibleKeys, setVisibleKeys] = useState<Record<string, boolean>>({});

  const toggleKeyVisibility = (id: string) => {
    setVisibleKeys(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const addKey = () => {
    setKeysState(prev => ({
      ...prev,
      [activeProvider]: [...prev[activeProvider], { id: uuidv4(), name: `Key ${prev[activeProvider].length + 1}`, key: '' }]
    }));
  };

  const removeKey = (id: string) => {
    setKeysState(prev => ({
      ...prev,
      [activeProvider]: prev[activeProvider].filter((k: ApiKeyItem) => k.id !== id)
    }));
  };

  const updateKey = (id: string, field: 'name' | 'key', value: string) => {
    setKeysState(prev => ({
      ...prev,
      [activeProvider]: prev[activeProvider].map((k: ApiKeyItem) => k.id === id ? { ...k, [field]: value } : k)
    }));
  };

  const handleSaveKeys = () => {
    updateApiKeys(keysState);
    toast.success('API Keys saved locally.');
  };

  return (
    <>
      <SectionHeader
        title="Providers & Keys"
        description="Keys stay in this browser and are only sent to the provider they belong to. Add several keys per provider and skillDB rotates to the next one when a key hits a rate limit."
      />
      <div className="bg-card border border-border rounded-xl p-6 shadow-sm flex flex-col md:flex-row gap-6">
        {/* Sidebar for selecting providers */}
        <div className="md:w-48 flex-shrink-0 flex flex-col gap-2">
           {[...PROVIDER_IDS.map(id => ({ id: id as string, label: PROVIDERS[id].name })), { id: 'nvidia', label: 'NVIDIA NIM' }].map(provider => (
              <button
                key={provider.id}
                onClick={() => setActiveProvider(provider.id)}
                className={`text-left px-4 py-2.5 rounded-lg text-sm font-medium transition-colors ${activeProvider === provider.id ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-muted'}`}
              >
                {provider.label}
              </button>
           ))}
        </div>

        {activeProvider === 'nvidia' ? <div className="flex-1"><NimCard /></div> : (
        <div className="flex-1 flex flex-col">
          <ProviderSetup id={activeProvider as ProviderId} />
          <div className="flex justify-between items-center mb-4">
             <h3 className="text-lg font-medium">
               {PROVIDERS[activeProvider as ProviderId].name} keys
               {providerDef(activeProvider as ProviderId).keyOptional && <span className="text-sm text-muted-foreground font-normal"> (optional)</span>}
             </h3>
             <button
               onClick={addKey}
               className="flex items-center gap-1.5 text-sm font-medium bg-muted hover:bg-accent text-foreground px-3 py-1.5 rounded-md transition-colors"
             >
               <Plus size={16} /> Add Key
             </button>
          </div>

          <div className="space-y-3 mb-6 flex-1 max-h-[300px] overflow-y-auto pr-2">
            {keysState[activeProvider]?.length === 0 ? (
               <div className="text-center py-8 border-2 border-dashed border-border rounded-xl">
                 <p className="text-muted-foreground text-sm">No keys added for {PROVIDERS[activeProvider as ProviderId].name} yet.</p>
               </div>
            ) : (
              keysState[activeProvider]?.map((k) => (
                <div key={k.id} className="flex gap-3 bg-muted border border-border rounded-lg p-3 group items-start">
                  <div className="flex-1 space-y-3">
                    <div className="flex gap-3">
                      <input
                        type="text"
                        value={k.name}
                        onChange={(e) => updateKey(k.id, 'name', e.target.value)}
                        placeholder="e.g. Free Tier Key 1"
                        className="w-1/3 border border-input bg-card rounded-md p-2 text-sm focus-visible:ring-2 focus-visible:ring-ring focus:outline-none"
                      />
                      <div className="relative flex-1">
                        <input
                          type={visibleKeys[k.id] ? "text" : "password"}
                          value={k.key}
                          onChange={(e) => updateKey(k.id, 'key', e.target.value)}
                          placeholder="API Key..."
                          className="w-full border border-input bg-card rounded-md p-2 text-sm font-mono focus-visible:ring-2 focus-visible:ring-ring focus:outline-none pr-10"
                        />
                        <button
                          onClick={() => toggleKeyVisibility(k.id)}
                          aria-label={visibleKeys[k.id] ? 'Hide key' : 'Show key'}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                        >
                          {visibleKeys[k.id] ? <EyeOff size={16} /> : <Eye size={16} />}
                        </button>
                      </div>
                    </div>
                  </div>
                  <button
                    onClick={() => removeKey(k.id)}
                    aria-label={`Remove ${k.name || 'key'}`}
                    className="text-muted-foreground hover:text-destructive transition-colors p-2 rounded-md hover:bg-accent"
                  >
                    <Trash2 size={18} />
                  </button>
                </div>
              ))
            )}
          </div>

          <div className="pt-4 border-t border-border flex justify-end">
            <button
              onClick={handleSaveKeys}
              className="flex items-center gap-2 bg-primary text-primary-foreground px-5 py-2 rounded-md hover:bg-primary/90 transition-colors text-sm font-medium"
            >
              <Save size={16} /> Save All Keys
            </button>
          </div>
        </div>
        )}
      </div>
    </>
  );
}
