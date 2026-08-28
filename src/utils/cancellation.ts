export class OperationCancelledError extends Error {
  constructor() {
    super("Operation cancelled.");
    this.name = "OperationCancelledError";
  }
}

export function throwIfAborted(signal: AbortSignal | undefined): void {
  if (signal?.aborted) {
    throw new OperationCancelledError();
  }
}

export function isOperationCancelled(error: unknown): boolean {
  return error instanceof OperationCancelledError;
}

export function waitWithSignal(milliseconds: number, signal: AbortSignal | undefined): Promise<void> {
  throwIfAborted(signal);

  return new Promise((resolve, reject) => {
    const timer = setTimeout(cleanupAndResolve, milliseconds);

    const onAbort = (): void => {
      clearTimeout(timer);
      cleanup();
      reject(new OperationCancelledError());
    };

    function cleanupAndResolve(): void {
      cleanup();
      resolve();
    }

    function cleanup(): void {
      signal?.removeEventListener("abort", onAbort);
    }

    signal?.addEventListener("abort", onAbort, { once: true });
  });
}
