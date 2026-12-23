import { randomUUID } from "node:crypto";
import type { RequestHandler } from "express";
import type { Logger } from "pino";
import { requestContext } from "./logger.js";

const REQUEST_ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export const requestLog = (logger: Logger): RequestHandler => (req, res, next) => {
  const sent = req.header("x-request-id");
  const requestId = sent && REQUEST_ID.test(sent) ? sent : randomUUID();
  const context = { requestId };
  const startedAt = performance.now();
  let logged = false;
  res.setHeader("X-Request-Id", requestId);

  const done = () => {
    if (logged) return;
    logged = true;
    const aborted = !res.writableFinished;
    const status = res.statusCode;
    const level = aborted ? "warn" : status >= 500 ? "error" : status >= 400 ? "warn" : "info";
    const entry = {
      method: req.method,
      path: req.originalUrl.split("?")[0],
      ...(!aborted && { status }),
      ms: Math.round(performance.now() - startedAt),
      ...(res.locals.errorCode && { code: res.locals.errorCode }),
    };
    requestContext.run(context, () => logger[level](entry, aborted ? "request aborted" : "request completed"));
  };
  res.on("finish", done);
  res.on("close", done);
  requestContext.run(context, next);
};
