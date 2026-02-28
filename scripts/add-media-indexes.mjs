import postgres from 'postgres';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load .env from parent directory
dotenv.config({ path: resolve(__dirname, '../.env') });

const DATABASE_URL = process.env.DATABASE_URL || 'postgresql://postgres:password@localhost:5432/emitenhub';
const sql = postgres(DATABASE_URL);
async function addMediaIndexes() {
   console.log('Adding indexes to media_metadata table...');

   try {
      // Index on file_path for faster lookups
      await sql`
         CREATE INDEX IF NOT EXISTS idx_media_metadata_file_path 
         ON media_metadata(file_path)
      `;
      console.log('✓ Created index on file_path');

      // Index on created_at for faster sorting
      await sql`
         CREATE INDEX IF NOT EXISTS idx_media_metadata_created_at 
         ON media_metadata(created_at DESC)
      `;
      console.log('✓ Created index on created_at');

      console.log('\n✅ All indexes created successfully!');
   } catch (error) {
      console.error('❌ Error creating indexes:', error);
      throw error;
   } finally {
      await sql.end();
   }
}

addMediaIndexes();
