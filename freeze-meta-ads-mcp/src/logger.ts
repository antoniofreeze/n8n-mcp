export type LogLevel = "debug" | "info" | "warn" | "error";

export type Logger = {
  debug(message: string, meta?: Record<string, unknown>): void;
  info(message: string, meta?: Record<string, unknown>): void;
  warn(message: string, meta?: Record<string, unknown>): void;
  error(message: string, meta?: Record<string, unknown>): void;
  writeAction(action: string, payload: unknown, meta?: Record<string, unknown>): void;
};

const SECRET_KEY_PATTERN = /(token|secret|password|authorization|access_token|client_secret)/i;

export function createLogger(service = "freeze-meta-ads-mcp"): Logger {
  const log = (level: LogLevel, message: string, meta: Record<string, unknown> = {}) => {
    const safeMeta = sanitize(meta) as Record<string, unknown>;
    const record = {
      time: new Date().toISOString(),
      level,
      service,
      message,
      ...safeMeta,
    };
    process.stderr.write(`${JSON.stringify(record)}\n`);
  };

  return {
    debug: (message, meta) => log("debug", message, meta),
    info: (message, meta) => log("info", message, meta),
    warn: (message, meta) => log("warn", message, meta),
    error: (message, meta) => log("error", message, meta),
    writeAction: (action, payload, meta = {}) =>
      log("info", "meta_write_action", {
        action,
        payload: sanitize(payload),
        ...meta,
      }),
  };
}

export function sanitize(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => sanitize(item));
  }

  if (value && typeof value === "object") {
    const sanitized: Record<string, unknown> = {};
    for (const [key, nestedValue] of Object.entries(value)) {
      sanitized[key] = SECRET_KEY_PATTERN.test(key) ? "[REDACTED]" : sanitize(nestedValue);
    }
    return sanitized;
  }

  if (typeof value === "string" && value.startsWith("Bearer ")) {
    return "Bearer [REDACTED]";
  }

  return value;
}
