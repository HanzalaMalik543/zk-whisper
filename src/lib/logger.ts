type LogLevel = "info" | "warn" | "error" | "debug";

interface LogEntry {
  level: LogLevel;
  message: string;
  timestamp: string;
  context?: Record<string, unknown>;
}

function createLogEntry(
  level: LogLevel,
  message: string,
  context?: Record<string, unknown>
): LogEntry {
  return {
    level,
    message,
    timestamp: new Date().toISOString(),
    ...(context && { context }),
  };
}

function formatLogEntry(entry: LogEntry): string {
  const contextStr = entry.context ? ` ${JSON.stringify(entry.context)}` : "";
  return `[${entry.timestamp}] [${entry.level.toUpperCase()}] ${entry.message}${contextStr}`;
}

function writeLog(entry: LogEntry): void {
  const formatted = formatLogEntry(entry);

  if (typeof window === "undefined") {
    if (entry.level === "error") {
      process.stderr.write(formatted + "\n");
    } else {
      process.stdout.write(formatted + "\n");
    }
  }
}

export const logger = {
  info(message: string, context?: Record<string, unknown>): void {
    writeLog(createLogEntry("info", message, context));
  },

  warn(message: string, context?: Record<string, unknown>): void {
    writeLog(createLogEntry("warn", message, context));
  },

  error(message: string, context?: Record<string, unknown>): void {
    writeLog(createLogEntry("error", message, context));
  },

  debug(message: string, context?: Record<string, unknown>): void {
    if (process.env.NODE_ENV === "development") {
      writeLog(createLogEntry("debug", message, context));
    }
  },
};