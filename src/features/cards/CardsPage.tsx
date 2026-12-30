import { CreditCard, Plus } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { useApp } from '@/app/context';
import { cardSummary } from '@/domain/cards';
import { formatDay } from '@/domain/dates';
import { isCard } from '@/domain/ledger';
import { formatINR, sumBy } from '@/domain/money';
import { Button, IconButton } from '@/ui/Button';
import { Card, EmptyState, Page, Row } from '@/ui/layout';
import { CardFace } from './CardFace';
import { CardSheet } from './CardSheet';

export function CardsPage() {
  const { data, today } = useApp();
  const [adding, setAdding] = useState(false);
  const summaries = data.accounts
    .filter(isCard)
    .filter((card) => !card.archived)
    .map((card) => cardSummary(card, data.transactions, data.statements, today));

  return (
    <Page
      title="Credit cards"
      back="/more"
      action={
        <IconButton label="Add a card" onClick={() => setAdding(true)}>
          <Plus />
        </IconButton>
      }
    >
      {summaries.length === 0 ? (
        <EmptyState
          icon={CreditCard}
          title="No cards yet"
          action={<Button onClick={() => setAdding(true)}>Add a card</Button>}
        >
          Track what's billed, what isn't, and what's due. Card numbers are never needed.
        </EmptyState>
      ) : (
        <Card>
          <dl>
            <Row
              strong
              label="Owed across all cards"
              value={formatINR(sumBy(summaries, (s) => Math.max(0, s.outstanding)))}
            />
            <Row
              label="Due on statements"
              value={formatINR(sumBy(summaries, (s) => s.latest?.remainingDue ?? 0))}
            />
            <Row label="Not yet billed" value={formatINR(sumBy(summaries, (s) => s.unbilled))} />
          </dl>
        </Card>
      )}
      {summaries.map((summary) => (
        <Link
          key={summary.card.id}
          to={`/cards/${summary.card.id}`}
          className="mx-auto block max-w-md rounded-card transition active:scale-[0.98]"
        >
          <CardFace summary={summary} />
          <p className="py-2 text-center text-sm text-muted">
            {summary.latest && summary.latest.remainingDue > 0
              ? `${formatINR(summary.latest.remainingDue)} due ${formatDay(summary.latest.statement.dueDate)}`
              : summary.latest
                ? 'Latest statement settled'
                : 'No statement recorded yet'}
          </p>
        </Link>
      ))}
      {adding && <CardSheet card={null} onClose={() => setAdding(false)} />}
    </Page>
  );
}
