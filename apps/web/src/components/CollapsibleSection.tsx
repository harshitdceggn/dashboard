import { useState, type ReactNode } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';

interface CollapsibleSectionProps {
  title: string;
  defaultOpen?: boolean;
  children: ReactNode;
}

/** A page section with a clickable header that expands/collapses its
 * content - lets a long analytics page be scanned by heading first, then
 * expanded only where the user wants detail. */
export default function CollapsibleSection({ title, defaultOpen = true, children }: CollapsibleSectionProps) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <section>
      <button type="button" className="collapsible-header" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <h2 className="collapsible-title">{title}</h2>
        {open ? <ChevronUp size={20} className="collapsible-chevron" /> : <ChevronDown size={20} className="collapsible-chevron" />}
      </button>
      {open && children}
    </section>
  );
}
