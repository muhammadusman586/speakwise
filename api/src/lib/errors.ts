import type { ErrorRequestHandler, RequestHandler } from "express";
import type { Logger } from "pino";
import { ZodError } from "zod";

export class HttpError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

export const notFound = (what: string) => new HttpError(404, "not_found", `${what} not found`);

export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(new HttpError(404, "route_not_found", `No route for ${req.method} ${req.path}`));
};

const BODY_ERRORS: Record<string, HttpError> = {
  "entity.parse.failed": new HttpError(400, "invalid_json", "The request body is not valid JSON"),
  "entity.too.large": new HttpError(413, "body_too_large", "The request body is too large"),
  "encoding.unsupported": new HttpError(415, "unsupported_encoding", "The request body encoding is not supported"),
  "charset.unsupported": new HttpError(415, "unsupported_encoding", "The request body encoding is not supported"),
  "request.aborted": new HttpError(400, "bad_request", "The request could not be read"),
  "request.size.invalid": new HttpError(400, "bad_request", "The request could not be read"),
};

function toHttpError(err: unknown) {
  if (err instanceof HttpError) return err;
  if (err instanceof URIError) return new HttpError(400, "bad_request", "The request URL is not valid");
  const type = (err as { type?: unknown } | null)?.type;
  return typeof type === "string" && Object.hasOwn(BODY_ERRORS, type) ? BODY_ERRORS[type] : undefined;
}

export const errorHandler = (logger: Logger): ErrorRequestHandler => (err, _req, res, next) => {
  if (res.headersSent) return next(err);
  if (err instanceof ZodError) {
    res.locals.errorCode = "validation_error";
    const issues = err.issues.map(({ path, message }) => ({ path, message }));
    res.status(400).json({ error: { code: "validation_error", message: "Invalid request", issues } });
    return;
  }
  const known = toHttpError(err);
  if (known) {
    res.locals.errorCode = known.code;
    res.status(known.status).json({ error: { code: known.code, message: known.message } });
    return;
  }
  res.locals.errorCode = "internal_error";
  logger.error({ err }, "Unhandled error");
  res.status(500).json({ error: { code: "internal_error", message: "Something went wrong" } });
};
