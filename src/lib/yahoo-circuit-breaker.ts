/**
 * Shared Yahoo Finance Circuit Breaker
 *
 * Dipakai oleh emiten.ts DAN yahoo-proxy.ts agar keduanya
 * berbagi state yang sama — saat Yahoo kena 429, SEMUA request
 * ke Yahoo (baik via emiten lib maupun via proxy endpoint) ikut diblokir.
 *
 * Circuit breaker reset otomatis setelah BACKOFF_MS berlalu.
 */

const BACKOFF_MS = 5 * 60 * 1000; // 5 menit

let blockedUntil = 0;
let totalBlocks = 0;

export function isYahooBlocked(): boolean {
   return Date.now() < blockedUntil;
}

export function blockYahoo(reason?: string): void {
   blockedUntil = Date.now() + BACKOFF_MS;
   totalBlocks++;
   console.warn(`[Yahoo CB] 🔴 Circuit breaker aktif${reason ? ` (${reason})` : ''} — skip Yahoo ${BACKOFF_MS / 60000} menit` + ` (sampai ${new Date(blockedUntil).toISOString()}, total blocks: ${totalBlocks})`);
}

export function resetYahoo(): void {
   blockedUntil = 0;
   console.log('[Yahoo CB] 🟢 Circuit breaker direset manual');
}

export function getYahooStatus(): { blocked: boolean; blockedUntil: number; totalBlocks: number } {
   return { blocked: isYahooBlocked(), blockedUntil, totalBlocks };
}
