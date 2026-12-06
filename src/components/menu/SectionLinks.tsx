import './sectionLinks.css';

export function SectionLinks<Id extends string>({ label, options, current, onSelect }: {
  label: string;
  options: readonly { id: Id; label: string }[];
  current: Id;
  onSelect: (id: Id) => void;
}) {
  return <nav className="arena-nav-inner section-links" aria-label={label}>
    {options.map(option => (
      <button key={option.id} type="button" aria-current={current === option.id ? 'page' : undefined} onClick={() => onSelect(option.id)}>
        {option.label}
      </button>
    ))}
  </nav>;
}
