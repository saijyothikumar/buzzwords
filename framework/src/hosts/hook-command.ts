import { loadConfig } from "../config/loader.js";
import { readStdin, runHook } from "./run-hook.js";
import { isHookEvent, isHostId } from "./wire.js";

export function isHostHookInvocation(argv: string[]): boolean {
  return argv[0] === "hook" && argv.includes("--host");
}

function readFlagValue(argv: string[], flag: string): string | undefined {
  const idx = argv.indexOf(flag);
  if (idx === -1) return undefined;
  return argv[idx + 1];
}

export async function runHostHookCommand(argv: string[]): Promise<void> {
  const hostRaw = readFlagValue(argv, "--host");
  const configPath = readFlagValue(argv, "--config");
  const eventRaw = argv[argv.length - 1];

  if (!isHostId(hostRaw) || !isHookEvent(eventRaw)) {
    process.stderr.write(`buzzwords hook: invalid host (${String(hostRaw)}) or event (${String(eventRaw)})\n`);
    process.exitCode = 0;
    return;
  }

  let config;
  try {
    config = loadConfig(configPath);
  } catch (err) {
    process.stderr.write(`buzzwords hook: ${err instanceof Error ? err.message : String(err)}\n`);
    process.exitCode = 0;
    return;
  }

  const stdinText = await readStdin(Math.min(config.hooks.timeoutMs, 5000));
  const output = await runHook(hostRaw, eventRaw, stdinText, config);
  if (output) {
    process.stdout.write(`${output}\n`);
  }
  process.exitCode = 0;
}
