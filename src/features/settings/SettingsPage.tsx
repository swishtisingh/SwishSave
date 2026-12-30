import { Download, ShieldCheck, Smartphone, Trash2, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { useApp } from '@/app/context';
import { emptyData } from '@/data/store';
import { parseBackup, type Backup } from '@/domain/backup';
import { formatFullDate, isISODate } from '@/domain/dates';
import { formatINR, toAmountInput } from '@/domain/money';
import { nowISO } from '@/lib/id';
import { Button } from '@/ui/Button';
import { MoneyField, requireAmount, Segmented, TextField } from '@/ui/form';
import { Card, Notice, Page, SectionTitle } from '@/ui/layout';
import { FormSheet } from '@/ui/Sheet';
import { exportBackup } from './backup';

function BufferSheet({ onClose }: { onClose: () => void }) {
  const { settings, actions, notify } = useApp();
  const [amount, setAmount] = useState(toAmountInput(settings.protectedBuffer));
  return (
    <FormSheet
      title="Protected buffer"
      onClose={onClose}
      onSubmit={async () => {
        await actions.updateSettings({
          protectedBuffer: requireAmount(amount, 'an amount', { allowZero: true }),
        });
        notify('Buffer saved');
      }}
    >
      <MoneyField
        label="Always keep back"
        value={amount}
        onChange={setAmount}
        hint="A cushion for surprises. It is never counted as safe to spend."
      />
    </FormSheet>
  );
}

const CLEAR_WORD = 'DELETE';

function ClearSheet({ onClose }: { onClose: () => void }) {
  const { actions } = useApp();
  const [typed, setTyped] = useState('');
  const ready = typed.trim().toUpperCase() === CLEAR_WORD;
  return (
    <FormSheet title="Clear all data" submitLabel="Close" onClose={onClose} onSubmit={() => {}}>
      <Notice tone="danger">
        This erases every account, transaction, budget and goal from this device. It can't be undone
        without a backup.
      </Notice>
      <TextField
        label={`Type ${CLEAR_WORD} to confirm`}
        autoCapitalize="characters"
        value={typed}
        onChange={setTyped}
      />
      <Button
        variant="danger"
        className="w-full"
        disabled={!ready}
        onClick={() => void actions.replaceAll(emptyData()).then(onClose)}
      >
        <Trash2 size={18} aria-hidden /> Erase everything
      </Button>
    </FormSheet>
  );
}

export function SettingsPage() {
  const { data, settings, today, actions, confirm, notify } = useApp();
  const fileInput = useRef<HTMLInputElement>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [sheet, setSheet] = useState<'buffer' | 'clear' | null>(null);

  const restore = async (backup: Backup) => {
    const taken = backup.exportedAt.slice(0, 10);
    const confirmed = await confirm({
      title: 'Replace everything on this device?',
      message: `This backup${isISODate(taken) ? ` from ${formatFullDate(taken)}` : ''} has ${backup.data.transactions.length} transactions. Your current data will be replaced, not merged.`,
      confirmLabel: 'Replace my data',
    });
    if (!confirmed) return;
    await actions.replaceAll(backup.data);
    notify('Backup restored');
  };

  const readFile = async (file: File) => {
    setErrors([]);
    const result = parseBackup(await file.text());
    if (!result.ok) return setErrors(result.errors);
    try {
      await restore(result.backup);
    } catch {
      setErrors(['The backup could not be saved. Your existing data is unchanged.']);
    }
  };

  return (
    <Page title="Settings" back="/more">
      <Card>
        <SectionTitle>Backup</SectionTitle>
        <p className="mb-3 text-sm text-muted">
          Everything is stored in this browser, on this device. Clearing website data, removing the
          app or losing your phone erases it, so keep a recent backup.
        </p>
        <p className="mb-4 text-sm">
          Last backup:{' '}
          <strong>
            {settings.lastBackupAt ? formatFullDate(settings.lastBackupAt.slice(0, 10)) : 'never'}
          </strong>
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          <Button
            onClick={async () => {
              if (!(await exportBackup(data, today))) return;
              await actions.updateSettings({ lastBackupAt: nowISO() });
              notify('Backup created');
            }}
          >
            <Download size={18} aria-hidden /> Export backup
          </Button>
          <Button variant="soft" onClick={() => fileInput.current?.click()}>
            <Upload size={18} aria-hidden /> Restore backup
          </Button>
        </div>
        <input
          ref={fileInput}
          type="file"
          accept="application/json,.json"
          aria-label="Backup file"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) void readFile(file);
          }}
        />
        {errors.length > 0 && (
          <div role="alert" className="mt-3">
            <Notice tone="danger">
              <p className="font-semibold">Nothing was changed. This file can't be restored:</p>
              <ul className="mt-1 list-disc pl-5">
                {errors.map((error) => (
                  <li key={error}>{error}</li>
                ))}
              </ul>
            </Notice>
          </div>
        )}
        <p className="mt-3 text-xs text-muted">
          Backup files are readable by anyone who opens them. Keep them somewhere private.
        </p>
      </Card>

      <Card>
        <SectionTitle>Appearance</SectionTitle>
        <Segmented
          label="Theme"
          value={settings.theme}
          onChange={(theme) => void actions.updateSettings({ theme })}
          options={[
            { value: 'system', label: 'Automatic' },
            { value: 'light', label: 'Light' },
            { value: 'dark', label: 'Dark' },
          ]}
        />
      </Card>

      <Card>
        <SectionTitle
          action={
            <Button size="sm" variant="soft" onClick={() => setSheet('buffer')}>
              Change
            </Button>
          }
        >
          Protected buffer
        </SectionTitle>
        <p className="text-sm text-muted">
          {formatINR(settings.protectedBuffer)} is always kept out of safe to spend.
        </p>
      </Card>

      <Card>
        <SectionTitle>
          <Smartphone size={18} aria-hidden className="mr-2 inline align-[-3px]" />
          Install on iPhone
        </SectionTitle>
        <ol className="list-decimal space-y-1 pl-5 text-sm text-muted">
          <li>Open this page in Safari.</li>
          <li>Tap the Share button.</li>
          <li>Choose Add to Home Screen, then Add.</li>
        </ol>
        <p className="mt-3 text-sm text-muted">
          The Home Screen app keeps its own data, separate from Safari. If you started in Safari,
          export a backup there and restore it in the app.
        </p>
      </Card>

      <Card>
        <SectionTitle>
          <ShieldCheck size={18} aria-hidden className="mr-2 inline align-[-3px]" />
          Privacy
        </SectionTitle>
        <p className="text-sm text-muted">
          There are no accounts, analytics or trackers, and your financial data is never sent
          anywhere. It is not separately encrypted, though: anyone who can unlock this device and
          open the app can read it.
        </p>
      </Card>

      <Button variant="danger" className="w-full" onClick={() => setSheet('clear')}>
        <Trash2 size={18} aria-hidden /> Clear all data
      </Button>
      {sheet === 'buffer' && <BufferSheet onClose={() => setSheet(null)} />}
      {sheet === 'clear' && <ClearSheet onClose={() => setSheet(null)} />}
    </Page>
  );
}
