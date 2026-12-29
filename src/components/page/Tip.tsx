import './page.css';

/** An explanation that takes one line: its first sentence shows, the rest opens under it. */
export function Tip({ children }: { children: string }) {
  const end = children.search(/[.!?] (?=[A-Z0-9"“])/);
  if (end < 0) return <p className="hint-text">{children}</p>;
  return <details className="hint-text page-tip"><summary>{children.slice(0, end + 1)}</summary>{children.slice(end + 2)}</details>;
}
