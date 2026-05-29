export type LogLevel = "debug" | "info" | "warn" | "error";

type LogContext = Record<string, unknown> | undefined;

const PREFIX = "[farm-app]";

function serializeContext(context?: LogContext): string {
  if (!context) return "";
  try {
    return ` ${JSON.stringify(context)}`;
  } catch {
    return " [unserializable-context]";
  }
}

function write(level: LogLevel, message: string, context?: LogContext) {
  const line = `${PREFIX} ${message}${serializeContext(context)}`;
  if (level === "debug") {
    console.debug(line);
    return;
  }
  if (level === "info") {
    console.info(line);
    return;
  }
  if (level === "warn") {
    console.warn(line);
    return;
  }
  console.error(line);
}

export const logger = {
  debug: (message: string, context?: LogContext) => write("debug", message, context),
  info: (message: string, context?: LogContext) => write("info", message, context),
  warn: (message: string, context?: LogContext) => write("warn", message, context),
  error: (message: string, context?: LogContext) => write("error", message, context),
};
