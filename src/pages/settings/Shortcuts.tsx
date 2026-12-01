import { ShortcutList } from '../../components/layout/ShortcutsDialog';
import { SectionHeader } from './SectionHeader';

export default function Shortcuts() {
  return (
    <>
      <SectionHeader title="Shortcuts" description="Press ? anywhere to see these. Shortcuts pause while you type in a field." />
      <div className="bg-card border border-border rounded-xl p-6 shadow-sm">
        <ShortcutList />
      </div>
    </>
  );
}
