import assert from "node:assert/strict";
import test from "node:test";
import {
  cacheRequestBody,
  readRequestBodyWithLimit,
  RequestBodyTooLargeError,
} from "../server/utils/request-body.ts";

function streamFrom(...chunks: Uint8Array[]): ReadableStream<Uint8Array> {
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(chunk);
      controller.close();
    },
  });
}

test("request bodies at the byte limit are read completely", async () => {
  const body = await readRequestBodyWithLimit(
    streamFrom(Uint8Array.of(1, 2), Uint8Array.of(3, 4)),
    4,
  );

  assert.deepEqual([...body], [1, 2, 3, 4]);
});

test("a missing content-length cannot bypass the streamed byte limit", async () => {
  await assert.rejects(
    readRequestBodyWithLimit(streamFrom(new Uint8Array(3), new Uint8Array(3)), 5),
    RequestBodyTooLargeError,
  );
});

test("a false smaller content-length cannot bypass the streamed byte limit", async () => {
  await assert.rejects(
    readRequestBodyWithLimit(streamFrom(new Uint8Array(3), new Uint8Array(3)), 5, "2"),
    RequestBodyTooLargeError,
  );
});

test("an oversized declared content-length is rejected before reading", async () => {
  let started = false;
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      started = true;
      controller.enqueue(new Uint8Array(1));
    },
  }, { highWaterMark: 0 });

  await assert.rejects(
    readRequestBodyWithLimit(stream, 5, "6"),
    RequestBodyTooLargeError,
  );
  assert.equal(started, false);
});

test("cached web request bodies remain readable by fetch-based handlers", async () => {
  const request = new Request("https://example.test/api", {
    method: "POST",
    body: "bounded body",
  });
  const body = await readRequestBodyWithLimit(request.body!, 64);
  const event = {
    _requestBody: undefined,
    web: { request },
  } as Parameters<typeof cacheRequestBody>[0];

  cacheRequestBody(event, body);

  assert.equal(await event.web?.request?.text(), "bounded body");
  assert.deepEqual(new Uint8Array(event._requestBody as ArrayBuffer), body);
});
