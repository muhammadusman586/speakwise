import { AsyncLocalStorage } from "node:async_hooks";
import { pino, type LoggerOptions } from "pino";
import { config } from "../config.js";

export const requestContext = new AsyncLocalStorage<{ requestId: string }>();

export function safeError(err: unknown, depth = 0, fromQuery = false): unknown {
  if (!(err instanceof Error)) return { message: "A value that is not an error was thrown" };
  const { query, code, cause } = err as Error & { query?: unknown; code?: unknown };
  const isQuery = "params" in err && typeof query === "string";
  const message = isQuery ? `Failed query: ${query}` : fromQuery ? "Database error" : err instanceof SyntaxError ? "Could not parse the text" : err.message;
  return {
    type: err.constructor.name,
    message,
    ...(code !== undefined && { code }),
    stack: err.stack?.replace(err.message, () => message),
    ...(cause !== undefined && depth < 3 && { cause: safeError(cause, depth + 1, isQuery || fromQuery) }),
  };
}

export const loggerOptions: LoggerOptions = {
  level: config.NODE_ENV === "test" ? "silent" : "info",
  mixin: () => ({ ...requestContext.getStore() }),
  serializers: { err: (err) => safeError(err) },
};

export const logger = pino({
  ...loggerOptions,
  transport: config.NODE_ENV === "development" ? { target: "pino-pretty", options: { colorize: true } } : undefined,
});
