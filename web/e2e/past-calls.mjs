import { AsyncLocalStorage } from "node:async_hooks";
import { Server } from "node:http";

const requestTime = new AsyncLocalStorage();
const emit = Server.prototype.emit;

Server.prototype.emit = function (event, req, ...rest) {
  const at = event === "request" && req.headers["x-e2e-now"];
  const run = () => emit.call(this, event, req, ...rest);
  return at ? requestTime.run(at, run) : run();
};

globalThis.Date = new Proxy(Date, {
  construct: (target, args, self) => Reflect.construct(target, args.length ? args : [requestTime.getStore() ?? target.now()], self),
});
