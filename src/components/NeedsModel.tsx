import { Link } from 'react-router-dom';
import { useStore } from '@/src/store/useStore';
import { allModels, useCatalog } from '@/src/lib/ai/catalog';
import { isUsable, resolveRoute, type Task } from '@/src/lib/ai/routing';

/** True when the task's route has at least one model whose provider has a key or endpoint. */
export function useHasModel(task: Task): boolean {
  const { apiKeys, preferences } = useStore();
  const catalog = useCatalog();
  const route = resolveRoute(task, preferences, apiKeys, allModels(catalog));
  return route.models.some((m) => isUsable(m.provider, apiKeys, preferences));
}

const linkClass =
  'inline-flex items-center justify-center px-4 py-2 rounded-lg text-sm font-medium transition-colors';
const primaryLink = `${linkClass} bg-primary text-primary-foreground hover:bg-primary/90`;
const secondaryLink = `${linkClass} bg-secondary text-secondary-foreground border border-border hover:bg-accent`;

export function NeedsModel({ feature }: { task: Task; feature: string }) {
  return (
    <div className="bg-card border border-border rounded-xl shadow-sm p-6 flex flex-col gap-4">
      <div>
        <h2 className="text-lg font-semibold">{feature} needs a model</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Free options: Gemini, Groq, OpenRouter free models, or on-device (beta).
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Link to="/settings/providers?open=gemini" className={primaryLink}>
          Add a Gemini key
        </Link>
        <Link to="/settings/providers?open=groq" className={secondaryLink}>
          Add a Groq key
        </Link>
        <Link to="/settings/providers?open=openrouter" className={secondaryLink}>
          Use OpenRouter free models
        </Link>
        <Link to="/settings/on-device" className={secondaryLink}>
          On-device (beta)
        </Link>
      </div>
      <Link to="/settings/models" className="text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground self-start">
        Already have a key for another provider? Pick a model
      </Link>
    </div>
  );
}
