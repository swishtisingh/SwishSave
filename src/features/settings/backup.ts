import { createBackup } from '@/domain/backup';
import { daysBetween, type ISODate } from '@/domain/dates';
import type { AppData, Settings } from '@/domain/schema';

const REMIND_AFTER_DAYS = 14;

/** Due once there is something worth losing and no backup in the last two weeks. */
export function backupIsDue(data: AppData, settings: Settings, today: ISODate): boolean {
  if (data.transactions.length < 5) return false;
  const since = (settings.lastBackupAt ?? settings.createdAt).slice(0, 10);
  return settings.lastBackupAt === null
    ? data.transactions.length >= 10 || daysBetween(since, today) >= 3
    : daysBetween(since, today) >= REMIND_AFTER_DAYS;
}

/**
 * Hands the backup to the user: the share sheet on iOS (Save to Files), or a
 * download elsewhere. The file is built in memory and never cached.
 * Resolves false when the user cancels.
 */
export async function exportBackup(data: AppData, today: ISODate): Promise<boolean> {
  const json = JSON.stringify(createBackup(data, new Date().toISOString()), null, 2);
  const name = `swishsave-backup-${today}.json`;
  const file = new File([json], name, { type: 'application/json' });

  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return true;
    } catch (error) {
      if ((error as DOMException).name === 'AbortError') return false;
      // Sharing files failed on this device, so fall through to a download.
    }
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return true;
}
