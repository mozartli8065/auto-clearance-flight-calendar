interface KVNamespace {
  get(key: string, type?: 'text'): Promise<string | null>;
  get(key: string, type: 'json'): Promise<unknown>;
  put(key: string, value: string): Promise<void>;
  delete(key: string): Promise<void>;
}

interface Fetcher {
  fetch(input: Request | string, init?: RequestInit): Promise<Response>;
}

interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}

interface Env {
  ASSETS?: Fetcher;
  FLIGHTS_KV?: KVNamespace;
  SYNC_SECRET?: string;
  TRIGGER_PIN?: string;
  GITHUB_PAT?: string;
  GITHUB_REPO?: string;
  GITHUB_WORKFLOW_FILE?: string;
  GITHUB_BRANCH?: string;
}

interface EventContext<E = Env> {
  request: Request;
  env: E;
  params: Record<string, string | string[]>;
  waitUntil(promise: Promise<unknown>): void;
  next(input?: Request | string, init?: RequestInit): Promise<Response>;
}

type PagesFunction<E = Env> = (
  context: EventContext<E>,
) => Response | Promise<Response>;
