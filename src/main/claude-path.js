const path = require('path');
const fs = require('fs');
const { execSync } = require('child_process');

let cachedPath = null;

// Resolve the full path to the claude binary.
// Electron doesn't always inherit the user's shell PATH,
// so we check common install locations and fall back to `where`/`which`.
function getClaudePath() {
  if (cachedPath) return cachedPath;

  const home = process.env.USERPROFILE || process.env.HOME || '';

  const candidates = [
    // Native installer on Windows
    path.join(home, '.local', 'bin', 'claude.exe'),
    path.join(home, '.local', 'bin', 'claude'),
    // npm global installs
    path.join(home, 'AppData', 'Roaming', 'npm', 'claude.cmd'),
    path.join(home, 'AppData', 'Roaming', 'npm', 'claude'),
    // Linux / macOS common paths
    '/usr/local/bin/claude',
    '/usr/bin/claude',
  ];

  for (const p of candidates) {
    if (fs.existsSync(p)) {
      cachedPath = p;
      console.log(`[claude-path] Found claude at: ${p}`);
      return cachedPath;
    }
  }

  // Last resort: ask the shell
  try {
    const cmd = process.platform === 'win32' ? 'where claude' : 'which claude';
    const result = execSync(cmd, { timeout: 5000 }).toString().trim().split('\n')[0];
    if (result && fs.existsSync(result)) {
      cachedPath = result;
      console.log(`[claude-path] Found claude via shell: ${result}`);
      return cachedPath;
    }
  } catch {
    // ignore
  }

  throw new Error(
    'Could not find the Claude Code binary. ' +
    'Make sure Claude Code is installed (https://claude.ai/install.sh) ' +
    'and accessible on your system.'
  );
}

module.exports = { getClaudePath };
