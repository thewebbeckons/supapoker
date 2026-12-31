import type { H3Event } from "h3";

export const MAX_API_REQUEST_BYTES = 64 * 1024;

export class RequestBodyTooLargeError extends Error {
  readonly maximumBytes: number;

  constructor(maximumBytes: number) {
    super(`Request body exceeds the ${maximumBytes} byte limit.`);
    this.name = "RequestBodyTooLargeError";
    this.maximumBytes = maximumBytes;
  }
}

export function getUnconsumedRequestBodyStream(
  event: H3Event,
): ReadableStream<Uint8Array> | undefined {
  const webStream = event.web?.request?.body;
  if (webStream) return webStream;

  const contentLength = Number.parseInt(getRequestHeader(event, "content-length") ?? "", 10);
  const transferEncoding = getRequestHeader(event, "transfer-encoding") ?? "";
  if (!contentLength && !/\bchunked\b/i.test(transferEncoding)) return undefined;

  return getRequestWebStream(event);
}

export function cacheRequestBody(event: H3Event, body: Uint8Array<ArrayBuffer>): void {
  event._requestBody = body.buffer;

  if (event.web?.request) {
    event.web.request = new Request(event.web.request, { body: body.buffer });
  }
}

export async function readRequestBodyWithLimit(
  stream: ReadableStream<Uint8Array>,
  maximumBytes: number,
  declaredContentLength?: string,
): Promise<Uint8Array<ArrayBuffer>> {
  const declaredBytes = Number(declaredContentLength);
  if (
    declaredContentLength !== undefined
    && Number.isSafeInteger(declaredBytes)
    && declaredBytes > maximumBytes
  ) {
    throw new RequestBodyTooLargeError(maximumBytes);
  }

  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let receivedBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      receivedBytes += value.byteLength;
      if (receivedBytes > maximumBytes) {
        try {
          await reader.cancel();
        } catch {
          // The size error is the useful response even if cancellation fails.
        }
        throw new RequestBodyTooLargeError(maximumBytes);
      }

      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const body = new Uint8Array(new ArrayBuffer(receivedBytes));
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return body;
}
