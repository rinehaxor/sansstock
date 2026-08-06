/**
 * Shared Yahoo Finance Circuit Breaker (Silent Stub)
 */

export function isYahooBlocked(): boolean {
   return false;
}

export function blockYahoo(_reason?: string): void {
   // Silent stub
}

export function resetYahoo(): void {
   // Silent stub
}

export function getYahooStatus(): { blocked: boolean; blockedUntil: number; totalBlocks: number } {
   return { blocked: false, blockedUntil: 0, totalBlocks: 0 };
}
