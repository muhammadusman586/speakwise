import { pino, type LoggerOptions } from "pino";
import { config } from "../config.js";

export const loggerOptions: LoggerOptions = {
  level: config.NODE_ENV === "test" ? "silent" : "info",
  redact: {
    paths: [
      "req.headers.authorization",
      "req.headers.cookie",
      'req.headers["x-agent-key"]',
      'res.headers["set-cookie"]',
    ],
    censor: "[redacted]",
  },
};

export const logger = pino({
  ...loggerOptions,
  transport: config.NODE_ENV === "development" ? { target: "pino-pretty", options: { colorize: true } } : undefined,
});
