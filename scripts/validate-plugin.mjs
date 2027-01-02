// scripts/validate-plugin.mjs
// ---------------------------------------------------------------------------
// Claude Code's own check of the plugin (plugin/) and of the marketplace that lists it
// (.claude-plugin/marketplace.json): claude plugin validate --strict. The plugin is also checked
// with --profile directory: it must be one that Claude Code's plugin directory would accept.
//
// It needs Claude Code on this computer: the claude command, the program named in CLAUDE_BIN, or
// the copy that comes with the VS Code extension. Without it, it fails and says so.
//
// Run with: npm run plugin:validate
// ---------------------------------------------------------------------------
import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('../', import.meta.url))
const windows = process.platform === 'win32'

/** The Claude Code program: CLAUDE_BIN, the claude command, or the newest copy in the VS Code extensions. */
function findClaude() {
  if (process.env.CLAUDE_BIN) return process.env.CLAUDE_BIN
  const onPath = spawnSync(windows ? 'where' : 'which', ['claude'], { encoding: 'utf8' })
  if (onPath.status === 0 && onPath.stdout.trim()) return onPath.stdout.split(/\r?\n/)[0].trim()
  const extensions = join(homedir(), '.vscode', 'extensions')
  if (!existsSync(extensions)) return null
  const folders = readdirSync(extensions)
    .filter((name) => name.startsWith('anthropic.claude-code-'))
    .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))
  for (const folder of folders) {
    const program = join(extensions, folder, 'resources', 'native-binary', windows ? 'claude.exe' : 'claude')
    if (existsSync(program)) return program
  }
  return null
}

const claude = findClaude()
if (!claude) {
  console.error('plugin:validate: Claude Code was not found. Install it, or set CLAUDE_BIN to the claude program.')
  process.exit(1)
}

const runs = [
  { label: 'the plugin', args: ['plugin', 'validate', '--strict', 'plugin'] },
  { label: 'the plugin, for the plugin directory', args: ['plugin', 'validate', '--strict', '--profile', 'directory', 'plugin'] },
  { label: 'the marketplace', args: ['plugin', 'validate', '--strict', '.'] },
]
let failed = 0
for (const { label, args } of runs) {
  const run = spawnSync(claude, args, { cwd: ROOT, encoding: 'utf8', shell: /\.(cmd|bat)$/i.test(claude) })
  const output = `${run.stdout ?? ''}${run.stderr ?? ''}`.trim()
  const ok = run.status === 0
  if (!ok) failed++
  console.log(`${ok ? '✓' : '✗'} ${label}\n${output.replace(/^/gm, '    ')}\n`)
}
console.log(failed ? `plugin:validate: ${failed} of ${runs.length} checks failed` : `plugin:validate: all ${runs.length} checks passed`)
process.exit(failed ? 1 : 0)
