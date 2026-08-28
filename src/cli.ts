import { parseCliOptions } from "./cli-options.js";
import { run } from "./index.js";
import { redactText, Logger } from "./utils/logger.js";

const logger = new Logger();
const controller = new AbortController();
let interruptExitCode: number | undefined;

const onSigint = (): void => {
  interruptExitCode = 130;
  controller.abort();
};
const onSigterm = (): void => {
  interruptExitCode = 143;
  controller.abort();
};
process.once("SIGINT", onSigint);
process.once("SIGTERM", onSigterm);

try {
  const options = parseCliOptions(process.argv.slice(2));
  await run({ ...options, signal: controller.signal }, logger);
} catch (error) {
  logger.error(redactText(error instanceof Error ? error.message : "Unknown error."));
  process.exitCode = interruptExitCode ?? 1;
} finally {
  process.off("SIGINT", onSigint);
  process.off("SIGTERM", onSigterm);
}
