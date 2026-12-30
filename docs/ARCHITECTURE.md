# Architecture

SwishSave has four layers. Dependencies point one way: down this list.

| Layer     | Folder           | Responsibility                                        | May import             |
| --------- | ---------------- | ----------------------------------------------------- | ---------------------- |
| App shell | `src/app`        | Startup, routing, navigation, shared context          | everything below       |
| Features  | `src/features/*` | One folder per screen, with its own sheets and labels | data, domain, ui       |
| Data      | `src/data`       | IndexedDB, in-memory store, user operations           | domain                 |
| Domain    | `src/domain`     | All financial rules, as pure functions                | nothing outside itself |

`src/ui` holds the design system and `src/lib` small utilities. ESLint enforces the domain
layer's isolation: importing React, storage or UI code there fails lint.

## How a change flows

1. A form validates input and calls one function in `data/actions.ts`.
2. The action works out every record affected and calls `commit` once.
3. The repository writes them in a single IndexedDB transaction: all or nothing.
4. Only then does the in-memory store update and React re-render.

Balances, dues and progress are never stored. They are always recalculated from transactions, so
they cannot drift out of step.

## Money rules

- Amounts are integers in paise. Rupee decimals exist only in `parseRupees` and `formatINR`.
- `postings()` in `domain/ledger.ts` is the only code that decides how a transaction moves balances.
- `spendingOf()` beside it is the only code that decides what counts as spending.
- Card balances are liabilities, held as negative numbers.

| Transaction                       | Bank  | Card owed | Spending | Income |
| --------------------------------- | ----- | --------- | -------- | ------ |
| Expense from bank                 | down  |           | up       |        |
| Expense on card                   |       | up        | up       |        |
| Card repayment                    | down  | down      |          |        |
| Refund to card                    |       | down      | down     |        |
| Interest, GST or fee              |       | up        | up       |        |
| Transfer, savings or deposit      | moves |           |          |        |
| Salary, bonus or interest earned  | up    |           |          | up     |
| Friend repays you                 | up    |           |          |        |
| Reconciliation or opening balance | set   | set       |          |        |
| Set aside for a goal              |       |           |          |        |

**Safe to spend** = bank and cash balances − reservations − protected buffer. Reservations are money
set aside for bills and card statements, plus money set aside for goals. Paying a bill uses up its own
reservation first, so safe to spend stays the same when a fully covered bill is paid.

**Statements.** A repayment counts towards a statement when it is dated after it, or linked to it.
Only a card's latest statement is a bill, because it already includes older unpaid amounts. A
statement older than the card's opening balance is treated as part of that balance.

**Interest estimate** = sum of daily balances × monthly rate × 12 ÷ 365, plus 18% GST. It assumes
the interest-free period is lost, and is always labelled an estimate.

**Financial health** comes from the fixed rules in `assessHealth()`, and the app shows which ones fired.

- _Action required:_ safe to spend is negative, a bill is overdue, or the month's budget is exceeded.
- _Be careful:_ bills before the next income exceed free cash, a bill due within 7 days isn't fully
  set aside, the budget is at least 90% used, or an envelope is overspent.
- _On track:_ none of these apply.

## Extending it

- **New stored data:** add a schema and store in `domain/schema.ts`, then raise `DB_VERSION` in
  `data/db.ts`. For a breaking change, also raise `BACKUP_VERSION` and upgrade old backups in
  `domain/backup.ts`.
- **New transaction type:** add it to `transactionSchema`. TypeScript then flags every `switch` that
  needs a decision about it.
- **New screen:** add a folder in `features`, a route in `app/App.tsx` and an entry in
  `app/navigation.ts`.
- **Sync or encryption later:** implement the `Repository` interface in `data/db.ts`.
