// The transport port: the only thing the client talks to. FetchTransport goes to the network; the
// mock transport (mock.ts) answers the same contract in memory. That keeps the client, the stores and
// the screens testable without a server, and the app runnable in a simulator without a backend.

export interface TransportRequest {
  method: string;
  url: string;
  headers: Record<string, string>;
  body?: string;
}

/** `headers` names are lowercase. */
export interface TransportResponse {
  status: number;
  headers: Record<string, string>;
  text: string;
}

export interface Transport {
  fetch(req: TransportRequest): Promise<TransportResponse>;
}

export class FetchTransport implements Transport {
  async fetch(req: TransportRequest): Promise<TransportResponse> {
    const res = await fetch(req.url, { method: req.method, headers: req.headers, body: req.body });
    const headers: Record<string, string> = {};
    res.headers.forEach((value, key) => {
      headers[key.toLowerCase()] = value;
    });
    return { status: res.status, headers, text: await res.text() };
  }
}
