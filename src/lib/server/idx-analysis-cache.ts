const VERSION_TTL = 5 * 60_000;
const RESULT_TTL = 24 * 60 * 60_000;
const RETRY_DELAY = 60_000;
const MAX_RESULTS = 128;

type SnapshotEntry = {
   value: unknown;
   version: string | null;
   expiresAt: number;
   retry?: { version: string | null; after: number };
};

export class AnalysisSnapshotCache {
   private version: string | null = null;
   private checkAfter = 0;
   private checking: Promise<string | null> | null = null;
   private entries = new Map<string, SnapshotEntry>();
   private pending = new Map<string, Promise<unknown>>();

   constructor(private readonly readVersion: () => Promise<string>, private readonly now = Date.now) {}

   private checkVersion(): Promise<string | null> {
      if (this.now() < this.checkAfter) return Promise.resolve(this.version);
      this.checking ??= Promise.resolve()
         .then(this.readVersion)
         .catch(() => null)
         .then((version) => {
            this.version = version;
            this.checkAfter = this.now() + VERSION_TTL;
            return version;
         })
         .finally(() => { this.checking = null; });
      return this.checking;
   }

   async get<T>(key: string, load: () => Promise<T>): Promise<T> {
      const version = await this.checkVersion();
      const cached = this.entries.get(key);
      if (cached) {
         this.entries.delete(key);
         this.entries.set(key, cached);
         const now = this.now();
         if (version === null
            || (cached.version === version && now < cached.expiresAt)
            || (cached.retry?.version === version && now < cached.retry.after)) {
            return cached.value as T;
         }
      }

      const pending = this.pending.get(key);
      if (pending) return pending as Promise<T>;

      const result = Promise.resolve()
         .then(load)
         .then((value) => {
            this.entries.delete(key);
            this.entries.set(key, { value, version, expiresAt: this.now() + RESULT_TTL });
            if (this.entries.size > MAX_RESULTS) {
               const oldest = this.entries.keys().next().value;
               if (oldest !== undefined) this.entries.delete(oldest);
            }
            return value;
         })
         .catch((error: unknown) => {
            if (!cached) throw error;
            cached.retry = { version, after: this.now() + RETRY_DELAY };
            return cached.value as T;
         })
         .finally(() => { this.pending.delete(key); });

      this.pending.set(key, result);
      return result;
   }
}
