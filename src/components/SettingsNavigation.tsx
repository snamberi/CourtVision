import './settingsNavigation.css';

export function SettingsNavigation<Section extends string>({ label, sections, active, onSelect }: {
  label: string;
  sections: readonly { id: Section; label: string }[];
  active: Section;
  onSelect: (section: Section) => void;
}) {
  return <nav className="settings-navigation" aria-label={label}>
    {sections.map(section => (
      <button key={section.id} type="button" aria-current={section.id === active ? 'page' : undefined} onClick={() => onSelect(section.id)}>
        {section.label}
      </button>
    ))}
  </nav>;
}
