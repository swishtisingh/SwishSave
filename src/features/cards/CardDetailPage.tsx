import { FilePlus2, Pencil } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Navigate, useParams } from 'react-router';
import { useApp } from '@/app/context';
import { currentBills } from '@/domain/bills';
import { cardSummary } from '@/domain/cards';
import { formatDay, formatFullDate } from '@/domain/dates';
import { isCard, newestFirst, touchesAccount } from '@/domain/ledger';
import { formatINR } from '@/domain/money';
import { statementKey } from '@/domain/recurrence';
import type { Statement } from '@/domain/schema';
import { Button, IconButton } from '@/ui/Button';
import { Card, Notice, Page, Row, SectionTitle } from '@/ui/layout';
import { BillCard } from '../bills/BillCard';
import { TransactionRow } from '../transactions/TransactionRow';
import { TransactionSheet } from '../transactions/TransactionSheet';
import { CardFace } from './CardFace';
import { CardSheet } from './CardSheet';
import { InterestEstimator } from './InterestEstimator';
import { StatementSheet } from './StatementSheet';

const PAGE_SIZE = 20;

export function CardDetailPage() {
  const { cardId } = useParams();
  const { data, today, actions, openEntry, notify } = useApp();
  const [sheet, setSheet] = useState<'card' | 'new-statement' | Statement | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [shown, setShown] = useState(PAGE_SIZE);
  const card = data.accounts.filter(isCard).find((c) => c.id === cardId);
  const history = useMemo(
    () => data.transactions.filter((tx) => cardId && touchesAccount(tx, cardId)).sort(newestFirst),
    [data.transactions, cardId],
  );
  if (!card) return <Navigate to="/cards" replace />;

  const summary = cardSummary(card, data.transactions, data.statements, today);
  const { latest } = summary;
  const bill =
    latest && currentBills(data, today).find((b) => b.key === statementKey(latest.statement.id));
  const statements = data.statements
    .filter((s) => s.cardId === card.id)
    .sort((a, b) => b.statementDate.localeCompare(a.statementDate));
  const openTx = data.transactions.find((tx) => tx.id === openId);

  return (
    <Page
      title={card.name}
      back="/cards"
      action={
        <IconButton label="Edit card" onClick={() => setSheet('card')}>
          <Pencil size={20} />
        </IconButton>
      }
    >
      <div className="mx-auto max-w-md">
        <CardFace summary={summary} />
      </div>
      <div className="grid grid-cols-3 gap-2">
        <Button
          size="sm"
          variant="soft"
          className="px-2"
          onClick={() => openEntry({ mode: 'new', kind: 'expense', accountId: card.id })}
        >
          Purchase
        </Button>
        <Button
          size="sm"
          variant="soft"
          className="px-2"
          onClick={() => openEntry({ mode: 'new', kind: 'refund', accountId: card.id })}
        >
          Refund
        </Button>
        <Button
          size="sm"
          variant="soft"
          className="px-2"
          onClick={() => openEntry({ mode: 'new', kind: 'card_charge', accountId: card.id })}
        >
          Charge
        </Button>
      </div>

      <Card>
        <SectionTitle>Where it stands</SectionTitle>
        <dl>
          <Row strong label="Total outstanding" value={formatINR(summary.outstanding)} />
          <Row label="Not yet billed" value={formatINR(summary.unbilled)} />
          {latest && (
            <>
              <div className="my-2 border-t border-line" />
              <Row
                label="Statement amount"
                hint={formatFullDate(latest.statement.statementDate)}
                value={formatINR(latest.statement.amount)}
              />
              <Row label="Paid towards it" value={formatINR(latest.paid)} />
              {latest.refunds > 0 && (
                <Row
                  label="Refunds since"
                  hint="Banks usually adjust these. Check your app before paying less."
                  value={formatINR(latest.refunds)}
                />
              )}
              <Row
                strong
                label="Remaining due"
                hint={`By ${formatFullDate(latest.statement.dueDate)}`}
                value={formatINR(latest.remainingDue)}
              />
              <Row label="Minimum still due" value={formatINR(latest.remainingMinimum)} />
            </>
          )}
        </dl>
        {latest && latest.difference !== 0 && (
          <div className="mt-3 space-y-2">
            <Notice tone="warn">
              Your bank's statement is {formatINR(Math.abs(latest.difference))}{' '}
              {latest.difference > 0 ? 'more' : 'less'} than your entries. A purchase or charge may
              be missing.
            </Notice>
            <Button
              size="sm"
              variant="plain"
              className="w-full"
              onClick={async () => {
                await actions.matchStatement(card, latest.statement, latest.difference);
                notify('Card matched to statement');
              }}
            >
              Adjust to match the statement
            </Button>
          </div>
        )}
        <Button variant="soft" className="mt-3 w-full" onClick={() => setSheet('new-statement')}>
          <FilePlus2 size={18} aria-hidden /> Record a statement
        </Button>
      </Card>

      {bill && bill.remaining > 0 ? (
        <BillCard bill={bill} />
      ) : (
        summary.outstanding > 0 && (
          <Button
            variant="plain"
            className="w-full"
            onClick={() => openEntry({ mode: 'new', kind: 'card_payment', accountId: card.id })}
          >
            Record an early repayment
          </Button>
        )
      )}

      {summary.outstanding > 0 && (
        <InterestEstimator card={card} dueDate={latest?.statement.dueDate ?? null} />
      )}

      {statements.length > 0 && (
        <Card>
          <SectionTitle>Statements</SectionTitle>
          <ul className="divide-y divide-line">
            {statements.map((statement) => (
              <li key={statement.id}>
                <button
                  type="button"
                  onClick={() => setSheet(statement)}
                  className="flex min-h-12 w-full items-center justify-between text-left"
                >
                  <span>
                    {formatFullDate(statement.statementDate)}
                    <span className="block text-xs text-muted">
                      Due {formatDay(statement.dueDate)}
                    </span>
                  </span>
                  <span className="tabular-nums">{formatINR(statement.amount)}</span>
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {history.length > 0 && (
        <Card>
          <SectionTitle>Card activity</SectionTitle>
          <div className="divide-y divide-line">
            {history.slice(0, shown).map((tx) => (
              <TransactionRow key={tx.id} tx={tx} onOpen={() => setOpenId(tx.id)} />
            ))}
          </div>
          {history.length > shown && (
            <Button
              size="sm"
              variant="plain"
              className="mt-2 w-full"
              onClick={() => setShown((count) => count + PAGE_SIZE)}
            >
              Show more
            </Button>
          )}
        </Card>
      )}

      {sheet === 'card' && <CardSheet card={card} onClose={() => setSheet(null)} />}
      {sheet && sheet !== 'card' && (
        <StatementSheet
          card={card}
          statement={sheet === 'new-statement' ? null : sheet}
          onClose={() => setSheet(null)}
        />
      )}
      {openTx && <TransactionSheet tx={openTx} onClose={() => setOpenId(null)} />}
    </Page>
  );
}
