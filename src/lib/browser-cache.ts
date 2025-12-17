/**
 * Client-side cache menggunakan localStorage
 * Untuk mengurangi Supabase API calls dan cached egress
 */

interface CacheEntry<T> {
   data: T;
   timestamp: number;
   ttl: number; // Time to live in milliseconds
}

class BrowserCache {
   private prefix = 'sansstocks_cache_';

   /**
    * Check if localStorage is available
    */
   private isLocalStorageAvailable(): boolean {
      try {
         const test = '__localStorage_test__';
         localStorage.setItem(test, test);
         localStorage.removeItem(test);
         return true;
      } catch {
         return false;
      }
   }

   /**
    * Get data from cache
    */
   get<T>(key: string): T | null {
      if (!this.isLocalStorageAvailable()) return null;

      try {
         const item = localStorage.getItem(this.prefix + key);
         if (!item) return null;

         const entry: CacheEntry<T> = JSON.parse(item);
         const now = Date.now();

         // Check if cache expired
         if (now - entry.timestamp > entry.ttl) {
            this.delete(key);
            return null;
         }

         return entry.data;
      } catch (error) {
         console.error('Error reading from cache:', error);
         return null;
      }
   }

   /**
    * Set data in cache
    */
   set<T>(key: string, data: T, ttl: number = 5 * 60 * 1000): void {
      if (!this.isLocalStorageAvailable()) return;

      try {
         const entry: CacheEntry<T> = {
            data,
            timestamp: Date.now(),
            ttl,
         };

         localStorage.setItem(this.prefix + key, JSON.stringify(entry));
      } catch (error) {
         // Handle QuotaExceededError
         if (error instanceof Error && error.name === 'QuotaExceededError') {
            console.warn('localStorage quota exceeded, clearing old cache');
            this.clearOldest();
            // Try again after clearing
            try {
               const entry: CacheEntry<T> = {
                  data,
                  timestamp: Date.now(),
                  ttl,
               };
               localStorage.setItem(this.prefix + key, JSON.stringify(entry));
            } catch {
               console.error('Failed to set cache after clearing');
            }
         } else {
            console.error('Error writing to cache:', error);
         }
      }
   }

   /**
    * Delete specific cache entry
    */
   delete(key: string): void {
      if (!this.isLocalStorageAvailable()) return;

      try {
         localStorage.removeItem(this.prefix + key);
      } catch (error) {
         console.error('Error deleting from cache:', error);
      }
   }

   /**
    * Clear all cache entries
    */
   clear(): void {
      if (!this.isLocalStorageAvailable()) return;

      try {
         const keys = Object.keys(localStorage);
         keys.forEach((key) => {
            if (key.startsWith(this.prefix)) {
               localStorage.removeItem(key);
            }
         });
      } catch (error) {
         console.error('Error clearing cache:', error);
      }
   }

   /**
    * Clear oldest cache entries (for quota management)
    */
   private clearOldest(): void {
      if (!this.isLocalStorageAvailable()) return;

      try {
         const entries: Array<{ key: string; timestamp: number }> = [];
         const keys = Object.keys(localStorage);

         keys.forEach((key) => {
            if (key.startsWith(this.prefix)) {
               try {
                  const item = localStorage.getItem(key);
                  if (item) {
                     const entry = JSON.parse(item);
                     entries.push({ key, timestamp: entry.timestamp });
                  }
               } catch {
                  // Invalid entry, remove it
                  localStorage.removeItem(key);
               }
            }
         });

         // Sort by timestamp (oldest first)
         entries.sort((a, b) => a.timestamp - b.timestamp);

         // Remove oldest 30%
         const removeCount = Math.ceil(entries.length * 0.3);
         for (let i = 0; i < removeCount; i++) {
            localStorage.removeItem(entries[i].key);
         }
      } catch (error) {
         console.error('Error clearing oldest cache:', error);
      }
   }

   /**
    * Get or fetch with automatic caching
    * Prevents race conditions by tracking pending promises
    */
   private pendingPromises: Map<string, Promise<any>> = new Map();

   async getOrFetch<T>(key: string, fetchFn: () => Promise<T>, ttl: number = 5 * 60 * 1000): Promise<T> {
      // Try to get from cache first
      const cached = this.get<T>(key);
      if (cached !== null) {
         return cached;
      }

      // Check if there's already a pending request for this key
      const pending = this.pendingPromises.get(key);
      if (pending) {
         return pending as Promise<T>;
      }

      // Create new promise and track it
      const promise = fetchFn()
         .then((data) => {
            this.set(key, data, ttl);
            this.pendingPromises.delete(key);
            return data;
         })
         .catch((error) => {
            this.pendingPromises.delete(key);
            throw error;
         });

      this.pendingPromises.set(key, promise);
      return promise;
   }

   /**
    * Get cache statistics
    */
   getStats(): { count: number; sizeKB: number } {
      if (!this.isLocalStorageAvailable()) {
         return { count: 0, sizeKB: 0 };
      }

      try {
         let count = 0;
         let totalSize = 0;
         const keys = Object.keys(localStorage);

         keys.forEach((key) => {
            if (key.startsWith(this.prefix)) {
               count++;
               const item = localStorage.getItem(key);
               if (item) {
                  totalSize += item.length * 2; // UTF-16 = 2 bytes per char
               }
            }
         });

         return {
            count,
            sizeKB: Math.round(totalSize / 1024),
         };
      } catch {
         return { count: 0, sizeKB: 0 };
      }
   }
}

// Singleton instance
export const browserCache = new BrowserCache();

// Cache keys constants
export const BROWSER_CACHE_KEYS = {
   ARTICLES_BY_CATEGORY: (categoryId: number, limit: number) => `articles:category:${categoryId}:limit:${limit}`,
   ARTICLE_DETAIL: (slug: string) => `article:${slug}`,
   CATEGORIES: 'categories:all',
} as const;
