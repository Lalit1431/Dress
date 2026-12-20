export type NextRequest = Request & {
  nextUrl: URL;
};

export function toNextRequest(request: Request): NextRequest {
  const req = request as NextRequest;
  if (!req.nextUrl) {
    Object.defineProperty(req, "nextUrl", {
      value: new URL(request.url),
      writable: false,
      enumerable: true,
    });
  }
  return req;
}

export class NextResponse extends Response {
  static json<T = unknown>(data: T, init?: ResponseInit): NextResponse {
    const headers = new Headers(init?.headers);
    if (!headers.has("content-type")) {
      headers.set("content-type", "application/json; charset=utf-8");
    }
    return new NextResponse(JSON.stringify(data), {
      ...init,
      headers,
    });
  }
}
