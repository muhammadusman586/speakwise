import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { BucketRecordingFiles } from "../src/modules/recordings/bucket.js";

const ID = "0b8f3f0e-6d3c-4f5a-9a51-1f0a6b0c7d11";
const OTHER = "0b8f3f0e-6d3c-4f5a-9a51-1f0a6b0c7d12";
const objects = new Map<string, Buffer>();
const authorizations: (string | undefined)[] = [];
let failing = false;

const server = createServer((req, res) => {
  const url = new URL(req.url!, "http://bucket");
  const key = url.pathname.replace(/^\/recordings\/?/, "");
  authorizations.push(req.headers.authorization);
  const chunks: Buffer[] = [];
  req.on("data", (chunk: Buffer) => chunks.push(chunk));
  req.on("end", () => {
    const reply = (status: number, body: string | Buffer = "") => res.writeHead(status, { "content-type": "application/xml" }).end(body);
    if (failing) return reply(403, "<Error><Code>AccessDenied</Code></Error>");
    if (req.method === "PUT") {
      objects.set(key, Buffer.concat(chunks));
      return reply(200);
    }
    if (req.method === "DELETE") {
      objects.delete(key);
      return reply(204);
    }
    if (!key) {
      const rows = [...objects].filter(([name]) => name.startsWith(url.searchParams.get("prefix")!));
      return reply(200, `<ListBucketResult>${rows.map(([name, data]) => `<Contents><Key>${name}</Key><Size>${data.length}</Size></Contents>`).join("")}</ListBucketResult>`);
    }
    const data = objects.get(key);
    return data ? reply(200, data) : reply(404, "<Error><Code>NoSuchKey</Code></Error>");
  });
});

let files: BucketRecordingFiles;
beforeAll(async () => {
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  files = new BucketRecordingFiles({
    bucket: "recordings",
    endpoint: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    region: "us-east-1",
    accessKeyId: "test",
    secretAccessKey: "test",
  });
});
afterAll(() => new Promise((resolve) => server.close(resolve)));
beforeEach(() => {
  objects.clear();
  authorizations.length = 0;
  failing = false;
});

describe("recordings in a bucket", () => {
  it("saves, reads and sizes parts with signed requests", async () => {
    await files.save(ID, Buffer.from("one"));
    await files.save(ID, Buffer.from("three"), 1);
    expect([...objects.keys()]).toEqual([`${ID}.audio`, `${ID}.1.audio`]);
    expect((await files.read(ID, 1))?.toString()).toBe("three");
    expect(await files.read(ID, 2)).toBeNull();
    expect(await files.sizes(ID)).toEqual(new Map([[0, 3], [1, 5]]));
    expect(authorizations.every((value) => value?.startsWith("AWS4-HMAC-SHA256"))).toBe(true);
  });

  it("removes every part of one call and nothing else", async () => {
    await files.save(ID, Buffer.from("one"));
    await files.save(ID, Buffer.from("two"), 1);
    await files.save(OTHER, Buffer.from("keep"));
    await files.remove(ID);
    expect([...objects.keys()]).toEqual([`${OTHER}.audio`]);
  });

  it("reports storage errors instead of hiding them", async () => {
    failing = true;
    await expect(files.read(ID)).rejects.toThrow();
    await expect(files.remove(ID)).rejects.toThrow();
  });
});
