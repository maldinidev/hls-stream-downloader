const sensitiveQueryKeyPattern = /token|expires|signature|sig|auth|key|policy|credential|session|jwt/i;

const supportsColor = process.stdout.isTTY && process.env.NO_COLOR === undefined;

const color = {
  dim: (value: string) => supportsColor ? `\u001b[2m${value}\u001b[0m` : value,
  green: (value: string) => supportsColor ? `\u001b[32m${value}\u001b[0m` : value,
  yellow: (value: string) => supportsColor ? `\u001b[33m${value}\u001b[0m` : value,
  red: (value: string) => supportsColor ? `\u001b[31m${value}\u001b[0m` : value
};

export class Logger {
  title(value: string): void {
    console.log(value);
    console.log("-".repeat(Math.max(24, value.length)));
    console.log();
  }

  step(index: number, total: number, value: string): void {
    console.log(`[${index}/${total}] ${value}`);
  }

  info(value: string): void {
    console.log(`      ${value}`);
  }

  success(value: string): void {
    console.log(`      ${color.green("✓")} ${value}`);
  }

  warn(value: string): void {
    console.log(`      ${color.yellow("!")} ${value}`);
  }

  error(value: string): void {
    console.error(color.red(value));
  }

  dim(value: string): string {
    return color.dim(value);
  }
}

export function redactUrl(value: string): string {
  try {
    const url = new URL(value);
    for (const key of Array.from(url.searchParams.keys())) {
      if (sensitiveQueryKeyPattern.test(key)) {
        const original = url.searchParams.get(key) ?? "";
        url.searchParams.set(key, redactValue(original));
      }
    }
    return url.toString();
  } catch {
    return value.replace(/([?&][^=&\s]*(?:token|expires|signature|sig|auth|key|policy|credential|session|jwt)[^=&\s]*=)([^&\s]+)/gi, (_match, prefix: string, secret: string) => `${prefix}${redactValue(secret)}`);
  }
}

export function redactText(value: string): string {
  return redactUrl(value)
    .replace(/((?:(?:proxy-)?authorization|x-auth-token|x-api-key)\s*:\s*)([^\r\n]+)/gi, "$1REDACTED")
    .replace(/((?:set-)?cookie\s*:\s*)([^\r\n]+)/gi, "$1REDACTED");
}

function redactValue(value: string): string {
  if (value.length <= 8) {
    return "REDACTED";
  }
  return `${value.slice(0, 6)}...REDACTED`;
}
