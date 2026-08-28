import { spawn } from "node:child_process";
import { OperationCancelledError } from "./cancellation.js";
import { redactText } from "./logger.js";

export interface RunProcessOptions {
  command: string;
  args: string[];
  cwd?: string;
  signal?: AbortSignal;
  onStdout?: (chunk: string) => void;
  onStderr?: (chunk: string) => void;
}

export class ToolNotFoundError extends Error {
  constructor(public readonly tool: string) {
    super(`${tool} is not installed or is not available in PATH.`);
  }
}

export class ProcessExecutionError extends Error {
  constructor(
    public readonly command: string,
    public readonly exitCode: number | null,
    public readonly details: string
  ) {
    super(`${command} exited with code ${formatExitCode(exitCode)}.${details ? `\n${details}` : ""}`);
    this.name = "ProcessExecutionError";
  }
}

export function runProcess(options: RunProcessOptions): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(options.command, options.args, {
      cwd: options.cwd,
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true
    });
    let stderr = "";
    let settled = false;
    let cancelled = false;
    let forceKillTimer: NodeJS.Timeout | undefined;

    const cleanup = (): void => {
      options.signal?.removeEventListener("abort", onAbort);
      if (forceKillTimer) {
        clearTimeout(forceKillTimer);
      }
    };

    const settle = (callback: () => void): void => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      callback();
    };

    const onAbort = (): void => {
      cancelled = true;
      child.kill();
      forceKillTimer = setTimeout(() => child.kill("SIGKILL"), 5_000);
      forceKillTimer.unref();
    };

    child.on("error", error => {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        settle(() => reject(new ToolNotFoundError(options.command)));
        return;
      }
      settle(() => reject(error));
    });

    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", chunk => options.onStdout?.(chunk));
    child.stderr.on("data", chunk => {
      stderr = appendTail(stderr, chunk, 16 * 1024);
      options.onStderr?.(chunk);
    });

    child.on("close", code => {
      if (cancelled || options.signal?.aborted) {
        settle(() => reject(new OperationCancelledError()));
        return;
      }
      if (code === 0) {
        settle(resolve);
        return;
      }
      const details = sanitizeProcessOutput(stderr).slice(-1200).trim();
      settle(() => reject(new ProcessExecutionError(options.command, code, details)));
    });

    if (options.signal?.aborted) {
      onAbort();
    } else {
      options.signal?.addEventListener("abort", onAbort, { once: true });
    }
  });
}

function sanitizeProcessOutput(value: string): string {
  return redactText(value);
}

function appendTail(current: string, chunk: string, maxLength: number): string {
  const combined = current + chunk;
  return combined.length > maxLength ? combined.slice(-maxLength) : combined;
}

function formatExitCode(code: number | null): string {
  if (code === null) {
    return "unknown";
  }
  return code > 0x7fffffff ? `0x${code.toString(16)}` : String(code);
}
