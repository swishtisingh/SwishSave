import type { CardSummary } from '@/domain/cards';
import { formatINR, percentOf } from '@/domain/money';
import { NETWORKS } from './presentation';

export function CardFace({ summary }: { summary: CardSummary }) {
  const { card, outstanding, availableLimit } = summary;
  const inCredit = outstanding < 0;
  return (
    <div className="hero flex aspect-[1.75] w-full max-w-md flex-col justify-between rounded-card p-5 text-left shadow-lg">
      <div className="flex justify-between gap-4">
        <div>
          <p className="text-lg font-semibold">{card.name}</p>
          <p className="text-sm text-white/75">{card.bank}</p>
        </div>
        <p className="text-sm font-semibold text-white/85">
          {NETWORKS.find((n) => n.value === card.network)!.label}
        </p>
      </div>
      <div>
        <p className="text-sm text-white/75">{inCredit ? 'In credit' : 'Total outstanding'}</p>
        <p className="font-round text-3xl font-bold">{formatINR(Math.abs(outstanding))}</p>
        {card.creditLimit > 0 && (
          <p className="mt-1 text-sm text-white/75">
            {formatINR(availableLimit)} available,{' '}
            {percentOf(Math.max(0, outstanding), card.creditLimit)}% of limit used
          </p>
        )}
      </div>
    </div>
  );
}
