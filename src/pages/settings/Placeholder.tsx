import { SectionHeader } from './SectionHeader';

export default function Placeholder({ title, description }: { title: string; description: string }) {
  return (
    <>
      <SectionHeader title={title} description={description} />
      <div className="border border-dashed border-border rounded-xl p-10 text-center text-sm text-muted-foreground">
        Not available yet. This section arrives in a later update.
      </div>
    </>
  );
}
