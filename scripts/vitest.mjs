/**
 * Starts Vitest from a consistently spelled path.
 *
 * On Windows, VS Code can open its terminal at "c:\..." instead of "C:\...".
 * Vitest then loads itself once per spelling and every test file fails with
 * "Cannot read properties of undefined (reading 'config')". The path has to be
 * right before Vitest loads, so its own config file is too late to fix it.
 */
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url)).replace(/^[a-z](?=:)/, (drive) =>
  drive.toUpperCase(),
);
const vitest = join(root, 'node_modules', 'vitest', 'vitest.mjs');
const { status } = spawnSync(process.execPath, [vitest, ...process.argv.slice(2)], {
  cwd: root,
  stdio: 'inherit',
});
process.exit(status ?? 1);
