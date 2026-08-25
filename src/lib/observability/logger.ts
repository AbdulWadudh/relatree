import { type SanitizeOptions, sanitize } from './redact';
import type { OpenObserveTransport } from './transport';

export const LOG_LEVELS = ['debug', 'info', 'warn', 'error'] as const;
export type LogLevel = (typeof LOG_LEVELS)[number];

const SEVERITY: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40 };

export type LogFields = Readonly<Record<string, unknown>>;

export interface LoggerOptions {
  readonly level: LogLevel;
  readonly service: string;
  readonly env: string;
  readonly version: string;
  readonly transport?: OpenObserveTransport;
  readonly console?: boolean;
  readonly sanitize?: SanitizeOptions;
}

export class Logger {
  private readonly options: LoggerOptions;
  private readonly bound: LogFields;

  constructor(options: LoggerOptions, bound: LogFields = {}) {
    this.options = options;
    this.bound = bound;
  }

  /** Returns a logger carrying additional fields, e.g. a request id, on every record. */
  child(fields: LogFields): Logger {
    return new Logger(this.options, { ...this.bound, ...fields });
  }

  debug(message: string, fields?: LogFields): void {
    this.write('debug', message, fields);
  }

  info(message: string, fields?: LogFields): void {
    this.write('info', message, fields);
  }

  warn(message: string, fields?: LogFields): void {
    this.write('warn', message, fields);
  }

  error(message: string, fields?: LogFields): void {
    this.write('error', message, fields);
  }

  private write(level: LogLevel, message: string, fields?: LogFields): void {
    if (SEVERITY[level] < SEVERITY[this.options.level]) return;

    const record = {
      // OpenObserve treats `_timestamp` as the record's time; ISO strings are accepted.
      _timestamp: new Date().toISOString(),
      level,
      message,
      service: this.options.service,
      env: this.options.env,
      version: this.options.version,
      ...(sanitize({ ...this.bound, ...fields }, this.options.sanitize) as Record<
        string,
        unknown
      >),
    };

    this.options.transport?.enqueue(record);

    const mirror = this.options.console ?? this.options.env !== 'production';
    if (mirror) {
      const sink =
        level === 'error' ? console.error : level === 'warn' ? console.warn : console.log;
      sink(`[${level}] ${message}`, record);
    }
  }
}
