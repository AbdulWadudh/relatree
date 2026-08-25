export interface OpenObserveOptions {
  readonly endpoint: string;
  readonly organization: string;
  readonly stream: string;
  readonly authorization: string;
  readonly batchSize?: number;
  readonly flushIntervalMs?: number;
  readonly timeoutMs?: number;
  /** Hard cap on buffered records. Telemetry must not be able to exhaust server memory. */
  readonly maxBufferSize?: number;
  readonly onError?: (error: unknown) => void;
}

const DEFAULTS = {
  batchSize: 100,
  flushIntervalMs: 5_000,
  timeoutMs: 5_000,
  maxBufferSize: 5_000,
} as const;

/**
 * Batching HTTP transport for `POST /api/{org}/{stream}/_json`.
 *
 * Two rules drive the design: a failed flush never propagates to the caller, and the buffer
 * is bounded. An observability backend being down or slow is a normal operating condition and
 * must not degrade the application that reports to it.
 */
export class OpenObserveTransport {
  private readonly options: Required<Omit<OpenObserveOptions, 'onError'>> &
    Pick<OpenObserveOptions, 'onError'>;
  private readonly url: string;
  private readonly authorization: string;
  private buffer: Record<string, unknown>[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;
  private inFlight: Promise<void> = Promise.resolve();
  private dropped = 0;

  constructor(options: OpenObserveOptions) {
    this.options = { ...DEFAULTS, ...options };
    const origin = options.endpoint.replace(/\/+$/, '');
    this.url = `${origin}/api/${options.organization}/${options.stream}/_json`;
    this.authorization = normalizeAuthorization(options.authorization);
  }

  get endpointUrl(): string {
    return this.url;
  }

  /** Number of records discarded because the buffer was full. Exposed for self-reporting. */
  get droppedCount(): number {
    return this.dropped;
  }

  get pendingCount(): number {
    return this.buffer.length;
  }

  enqueue(record: Record<string, unknown>): void {
    if (this.buffer.length >= this.options.maxBufferSize) {
      // Drop oldest: recent records describe the incident better than stale ones.
      this.buffer.shift();
      this.dropped += 1;
    }
    this.buffer.push(record);

    if (this.buffer.length >= this.options.batchSize) {
      void this.flush();
      return;
    }
    this.scheduleFlush();
  }

  private scheduleFlush(): void {
    if (this.timer !== null) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.flush();
    }, this.options.flushIntervalMs);
    // Never hold the process open for telemetry.
    this.timer.unref?.();
  }

  async flush(): Promise<void> {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (this.buffer.length === 0) return this.inFlight;

    const batch = this.buffer;
    this.buffer = [];
    this.inFlight = this.inFlight.then(() => this.send(batch));
    return this.inFlight;
  }

  private async send(batch: readonly Record<string, unknown>[]): Promise<void> {
    try {
      const response = await fetch(this.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: this.authorization,
        },
        body: JSON.stringify(batch),
        signal: AbortSignal.timeout(this.options.timeoutMs),
      });
      if (!response.ok) {
        const body = await response.text().catch(() => '');
        throw new Error(
          `OpenObserve ingest failed: HTTP ${response.status} ${body.slice(0, 200)}`,
        );
      }
    } catch (error) {
      // Swallow deliberately. Reporting an ingest failure by throwing would let the logging
      // backend take down the request it was only supposed to describe.
      this.options.onError?.(error);
    }
  }

  async close(): Promise<void> {
    await this.flush();
    await this.inFlight;
  }
}

const AUTH_SCHEME = /^(Basic|Bearer)\s/i;

function normalizeAuthorization(value: string): string {
  const trimmed = value.trim();
  return AUTH_SCHEME.test(trimmed) ? trimmed : `Basic ${trimmed}`;
}
