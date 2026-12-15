import { backendUrl } from "@/config/env";

const limit = 16_384;
const signatureHeaders = ["x-api-signature", "x-api-timestamp", "x-api-nonce"] as const;

export async function POST(request: Request) {
  const headers = new Headers({ "content-type": "application/json" });
  for (const name of signatureHeaders) {
    const value = request.headers.get(name);
    if (!value) return new Response(null, { status: 401 });
    headers.set(name, value);
  }
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return new Response(null, { status: 415 });
  }
  if (!request.body) return new Response(null, { status: 400 });
  const reader = request.body.getReader();
  const buffer = new Uint8Array(limit);
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (length + value.byteLength > limit) {
        await reader.cancel();
        return new Response(null, { status: 413 });
      }
      buffer.set(value, length);
      length += value.byteLength;
    }
    const response = await fetch(new URL("/api/araka/notification", backendUrl()), {
      method: "POST", headers, body: buffer.subarray(0, length), cache: "no-store",
      redirect: "error", signal: AbortSignal.timeout(5000),
    });
    return new Response(null, { status: response.status });
  } catch {
    return new Response(null, { status: 502 });
  } finally {
    reader.releaseLock();
  }
}
