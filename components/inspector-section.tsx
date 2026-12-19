import type { ReactNode } from "react";
import { ChevronDown, type LucideIcon } from "lucide-react";

export function InspectorSection({ title, icon: Icon, children, initiallyOpen = false, onToggle }: {
  title: string; icon: LucideIcon; children: ReactNode; initiallyOpen?: boolean; onToggle?: (open: boolean) => void;
}) {
  return <details className="control-section inspector-section" open={initiallyOpen} onToggle={(event) => onToggle?.(event.currentTarget.open)}>
    <summary><Icon aria-hidden="true" /><span>{title}</span><ChevronDown aria-hidden="true" /></summary>
    <div className="section-fields">{children}</div>
  </details>;
}
