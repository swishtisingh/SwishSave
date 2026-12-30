import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router';
import { TOOLS } from '@/app/navigation';
import { Page } from '@/ui/layout';

export function MorePage() {
  return (
    <Page title="More">
      <ul className="divide-y divide-line overflow-hidden rounded-card bg-surface shadow-card">
        {TOOLS.map(({ to, label, description, icon: Icon }) => (
          <li key={to}>
            <Link to={to} className="flex min-h-18 items-center gap-4 px-4 active:bg-sunken">
              <span className="grid size-10 place-items-center rounded-full bg-sage-soft text-primary">
                <Icon size={20} aria-hidden />
              </span>
              <span className="flex-1">
                <span className="block font-medium">{label}</span>
                <span className="block text-xs text-muted">{description}</span>
              </span>
              <ChevronRight size={18} aria-hidden className="text-muted" />
            </Link>
          </li>
        ))}
      </ul>
      <p className="text-center text-xs text-muted">SwishSave. Save it, until you make it.</p>
    </Page>
  );
}
