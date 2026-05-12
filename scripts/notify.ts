/**
 * macOS desktop notifications via terminal-notifier.
 *
 * If terminal-notifier isn't installed we silently no-op — notifications are a
 * nice-to-have. Install with: brew install terminal-notifier
 */

import { spawnSync } from 'child_process';

function hasTerminalNotifier(): boolean {
  const result = spawnSync('which', ['terminal-notifier'], { stdio: 'ignore' });
  return result.status === 0;
}

const installed = hasTerminalNotifier();

function send(args: string[]): void {
  if (!installed) return;
  // Use spawnSync with an args array — avoids shell interpolation issues with
  // titles/messages that contain quotes or special characters.
  spawnSync('terminal-notifier', args, { stdio: 'ignore' });
}

export function notifyDebateComplete(motion: string, outputFile: string, hadFailures: boolean): void {
  const truncated = motion.length > 80 ? motion.slice(0, 77) + '...' : motion;
  send([
    '-title', 'Debate complete',
    '-message', truncated,
    '-subtitle', hadFailures ? 'Finished with some failures' : 'All rounds completed',
    '-sound', 'default',
    '-open', outputFile,
    '-group', 'debate',
  ]);
}

export function notifyDebateError(message: string): void {
  send([
    '-title', 'Debate — error',
    '-message', message,
    '-sound', 'Basso',
    '-group', 'debate-error',
  ]);
}
