import sql from './db';
import { randomUUID } from 'crypto';

export interface Session {
   id: string;
   user_id: number;
   expires_at: Date;
   created_at: Date;
   last_accessed_at: Date;
}

/**
 * Create a new session for a user
 * Session expires in 30 days
 */
export async function createSession(userId: number): Promise<Session> {
   const sessionId = randomUUID();
   const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days

   await sql`
    INSERT INTO sessions (id, user_id, expires_at)
    VALUES (${sessionId}, ${userId}, ${expiresAt})
  `;

   return {
      id: sessionId,
      user_id: userId,
      expires_at: expiresAt,
      created_at: new Date(),
      last_accessed_at: new Date(),
   };
}

/**
 * Get session by ID (only if not expired)
 */
export async function getSession(sessionId: string): Promise<Session | null> {
   const rows = await sql`
    SELECT id, user_id, expires_at, created_at, last_accessed_at
    FROM sessions
    WHERE id = ${sessionId} AND expires_at > NOW()
  `;

   if (!rows[0]) return null;

   // Update last accessed time
   await sql`
    UPDATE sessions
    SET last_accessed_at = NOW()
    WHERE id = ${sessionId}
  `;

   return {
      id: rows[0].id,
      user_id: parseInt(rows[0].user_id),
      expires_at: new Date(rows[0].expires_at),
      created_at: new Date(rows[0].created_at),
      last_accessed_at: new Date(),
   };
}

/**
 * Delete a session (logout)
 */
export async function deleteSession(sessionId: string): Promise<void> {
   await sql`DELETE FROM sessions WHERE id = ${sessionId}`;
}

/**
 * Delete all sessions for a user
 */
export async function deleteUserSessions(userId: number): Promise<void> {
   await sql`DELETE FROM sessions WHERE user_id = ${userId}`;
}

/**
 * Cleanup expired sessions
 * Should be run periodically (e.g. daily cron job)
 */
export async function cleanupExpiredSessions(): Promise<number> {
   const result = await sql`
    DELETE FROM sessions 
    WHERE expires_at < NOW()
    RETURNING id
  `;
   return result.length;
}
