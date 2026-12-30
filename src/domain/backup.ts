import { z } from 'zod';
import { isSpendable } from './ledger';
import { appDataSchema, STORE_NAMES, type AppData, type Transaction } from './schema';

export const BACKUP_VERSION = 1;
const APP_NAME = 'SwishSave';

export interface Backup {
  app: typeof APP_NAME;
  version: number;
  exportedAt: string;
  data: AppData;
}

export const createBackup = (data: AppData, exportedAt: string): Backup => ({
  app: APP_NAME,
  version: BACKUP_VERSION,
  exportedAt,
  data,
});

export type BackupResult = { ok: true; backup: Backup } | { ok: false; errors: string[] };

const envelopeSchema = z.object({
  app: z.literal(APP_NAME),
  version: z.number().int().positive(),
  exportedAt: z.string().max(40),
  data: z.unknown(),
});

/** Checks a backup completely before anything on the device is touched. */
export function parseBackup(json: string): BackupResult {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return { ok: false, errors: ['This file is not valid JSON.'] };
  }
  const envelope = envelopeSchema.safeParse(raw);
  if (!envelope.success) return { ok: false, errors: ['This is not a SwishSave backup.'] };
  // When BACKUP_VERSION increases, upgrade older `data` here before validating.
  if (envelope.data.version > BACKUP_VERSION) {
    return {
      ok: false,
      errors: ['This backup comes from a newer version of SwishSave. Update the app first.'],
    };
  }
  const parsed = appDataSchema.safeParse(envelope.data.data);
  if (!parsed.success) {
    return {
      ok: false,
      errors: parsed.error.issues
        .slice(0, 5)
        .map((issue) => `${issue.path.join('.') || 'data'}: ${issue.message}`),
    };
  }
  const errors = integrityErrors(parsed.data);
  if (errors.length) return { ok: false, errors: errors.slice(0, 5) };
  const { app, version, exportedAt } = envelope.data;
  return { ok: true, backup: { app, version, exportedAt, data: parsed.data } };
}

/** Cross-record rules that individual schemas cannot express. */
export function integrityErrors(data: AppData): string[] {
  const errors: string[] = [];
  for (const store of STORE_NAMES) {
    const ids = data[store].map((row) => row.id);
    if (new Set(ids).size !== ids.length) errors.push(`${store}: contains duplicate ids`);
  }
  const accounts = new Map(data.accounts.map((a) => [a.id, a]));
  const goals = new Set(data.goals.map((g) => g.id));
  const isCardId = (id: string) => accounts.get(id)?.kind === 'card';
  const isAssetId = (id: string) => accounts.has(id) && !isCardId(id);

  const isValid = (tx: Transaction): boolean => {
    switch (tx.kind) {
      case 'expense':
      case 'refund':
      case 'adjustment':
        return accounts.has(tx.accountId);
      case 'income':
      case 'money_back':
        return isAssetId(tx.accountId);
      case 'transfer':
        return (
          tx.fromAccountId !== tx.toAccountId &&
          isAssetId(tx.fromAccountId) &&
          isAssetId(tx.toAccountId) &&
          (tx.goalId === null || goals.has(tx.goalId))
        );
      case 'card_payment':
        return isAssetId(tx.fromAccountId) && isCardId(tx.cardId);
      case 'card_charge':
        return isCardId(tx.cardId);
      case 'earmark':
        return goals.has(tx.goalId);
    }
  };
  for (const tx of data.transactions) {
    if (!isValid(tx)) errors.push(`transactions: "${tx.id}" refers to a missing or wrong account`);
  }
  for (const statement of data.statements) {
    if (!isCardId(statement.cardId)) errors.push(`statements: "${statement.id}" has no card`);
    if (statement.dueDate < statement.statementDate) {
      errors.push(`statements: "${statement.id}" is due before it was issued`);
    }
  }
  for (const source of data.incomeSources) {
    const account = accounts.get(source.accountId);
    if (!account || !isSpendable(account)) {
      errors.push(`incomeSources: "${source.id}" has no bank or cash account`);
    }
    if (source.heldAccountId && !isAssetId(source.heldAccountId)) {
      errors.push(`incomeSources: "${source.id}" refers to a missing account`);
    }
  }
  for (const budget of data.budgets) {
    const categories = budget.envelopes.flatMap((e) => e.categoryIds);
    if (new Set(categories).size !== categories.length) {
      errors.push(`budgets: ${budget.id} lists a category in two envelopes`);
    }
  }
  return errors;
}
