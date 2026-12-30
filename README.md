# SwishSave

**Save it, until you make it.** A private personal finance app for salaried life in India, built for
iPhone and installable from Safari.

It shows what's in your bank, what's already spoken for, and what is truly safe to spend. All data
stays in your browser: there is no server, account, analytics or bank connection.

## Run it

You need [Node.js](https://nodejs.org) 22.12 or later.

```bash
npm install
npm run dev
```

Open <http://localhost:5173/SwishSave/>. The `/SwishSave/` part is required.

| Command           | What it does                                                                 |
| ----------------- | ---------------------------------------------------------------------------- |
| `npm run dev`     | Development server                                                           |
| `npm test`        | Automated tests                                                              |
| `npm run check`   | Type check, lint and tests                                                   |
| `npm run build`   | Production build in `dist/`                                                  |
| `npm run preview` | Serve that build at <http://localhost:4173/SwishSave/>, with offline support |

## Deploy to GitHub Pages

Nothing deploys by itself. The deploy workflow runs only when you start it.

1. Push the code to GitHub.
2. In the repository, open **Settings → Pages** and set **Source** to **GitHub Actions**.
3. Open **Actions → Deploy to GitHub Pages → Run workflow**.

The app appears at `https://<username>.github.io/<repository>/`. The workflow sets the path from the
repository name. For a custom domain, build with `BASE_PATH=/`.

The published site contains only the app, never your data, but anyone with the link can open their own
empty copy.

## Install on iPhone

1. Open the deployed address in **Safari**.
2. Tap **Share**, then **Add to Home Screen**, then **Add**.
3. Open SwishSave from the Home Screen once while online. After that it works offline.

**Install before entering your data.** The Home Screen app and Safari keep separate storage. If you
have already started in Safari, export a backup there and restore it in the installed app.

## Your data

- Data is stored in IndexedDB on one device. Clearing website data, deleting the app or losing the
  phone erases it. **Export a backup regularly** from More → Settings and backup.
- Neither browser storage nor backup files are encrypted by SwishSave. Anyone who can unlock the
  device, or open the file, can read them.
- The production build has a Content Security Policy that stops the page contacting any other site.
- `.gitignore` excludes files named like SwishSave backups. Keep them out of the repository anyway.

## Status

### Completed

- Onboarding, with skip and restore
- Dashboard: safe to spend, reserves, expected income, bills, budget and financial health
- Transactions: quick add, edit, delete, search, filters and category totals
- Budget envelopes: template, moving money, rollover, warnings and daily allowance
- Bills: recurring schedules, reservations, part payments, skipping and one-off amounts
- Credit cards: several cards, statements, part payments, refunds, charges and interest estimates
- Salary planner: expected and received income, and allocation to bills and goals
- Savings goals: templates, milestones, set-aside money and transfers
- Reports, financial calendar, accounts and reconciliation
- Backup, validated restore, clear data and backup reminder
- Offline use, installation, update prompt, and light and dark themes

### Remaining

- Testing on a physical iPhone, including installation, the share sheet and the keyboard
- Background notifications: not available, and reminders appear only inside the app
- Encrypted backups and an app lock
- Sync between devices
- Loan (EMI) tracking with principal and interest split
- CSV or bank statement import
- Browser tests in CI (the automated tests cover calculations and storage)

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the design and accounting rules.
