import { createHash, randomBytes } from 'node:crypto';
import sql from './db';

type KeyRow = { token_sha256: string | null; updated_at: Date };
const hashPattern = /^[a-f0-9]{64}$/i;

export function isAutomationKeyTableMissing(error: unknown) {
   return error instanceof Error && 'code' in error && error.code === '42P01';
}

export async function readAutomationKey() {
   let installed = true;
   let row: KeyRow | undefined;
   try {
      [row] = await sql<KeyRow[]>
         `SELECT token_sha256, updated_at FROM automation_api_key WHERE singleton = true`;
   } catch (error) {
      if (!isAutomationKeyTableMissing(error)) throw error;
      installed = false;
   }
   if (row) return { hash: row.token_sha256, updatedAt: row.updated_at, installed };

   const legacyHash = process.env.EMITENHUB_AUTOMATION_TOKEN_SHA256 ?? '';
   return { hash: hashPattern.test(legacyHash) ? legacyHash : null, updatedAt: null, installed };
}

async function storeAutomationKey(hash: string | null) {
   const [row] = await sql<{ updated_at: Date }[]>`
      INSERT INTO automation_api_key (singleton, token_sha256) VALUES (true, ${hash})
      ON CONFLICT (singleton) DO UPDATE
      SET token_sha256 = EXCLUDED.token_sha256, updated_at = now()
      RETURNING updated_at
   `;
   return row.updated_at;
}

export async function rotateAutomationKey() {
   const token = randomBytes(32).toString('hex');
   const updatedAt = await storeAutomationKey(createHash('sha256').update(token).digest('hex'));
   return { token, updatedAt };
}

export function revokeAutomationKey() {
   // A stored null also disables keys configured through the legacy environment variable.
   return storeAutomationKey(null);
}
