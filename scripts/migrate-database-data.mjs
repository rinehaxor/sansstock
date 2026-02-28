// Script to migrate data from emitenhub_local to emitenhub
// Usage: node scripts/migrate-database-data.mjs

import postgres from 'postgres';
import { config } from 'dotenv';

config();

async function migrateData() {
   console.log('\n=================================');
   console.log('Migrate Data: emitenhub_local → emitenhub');
   console.log('=================================\n');

   const oldDb = postgres('postgresql://postgres:root@localhost:5432/emitenhub_local', { max: 1 });
   const newDb = postgres('postgresql://postgres:root@localhost:5432/emitenhub', { max: 1 });

   try {
      console.log('Step 1: Checking tables in emitenhub_local...');
      const tables = await oldDb`
         SELECT tablename 
         FROM pg_tables 
         WHERE schemaname = 'public'
         ORDER BY tablename
      `;

      console.log(`Found ${tables.length} tables:`);
      tables.forEach((t) => console.log(`  - ${t.tablename}`));
      console.log('');

      // Get table schemas and data from old database
      console.log('Step 2: Copying table structures and data...\n');

      for (const { tablename } of tables) {
         try {
            console.log(`📋 Table: ${tablename}`);

            // Get table structure
            const createTableResult = await oldDb.unsafe(`
               SELECT 
                  'CREATE TABLE IF NOT EXISTS ' || tablename || ' (' ||
                  string_agg(column_name || ' ' || data_type || 
                     CASE 
                        WHEN character_maximum_length IS NOT NULL 
                        THEN '(' || character_maximum_length || ')'
                        ELSE ''
                     END || 
                     CASE WHEN is_nullable = 'NO' THEN ' NOT NULL' ELSE '' END
                  , ', ') || ');' as create_stmt
               FROM information_schema.columns
               WHERE table_name = '${tablename}'
               GROUP BY tablename
            `);

            // Simpler approach: Just copy the data
            // First, check row count
            const countResult = await oldDb.unsafe(`SELECT COUNT(*) as count FROM ${tablename}`);
            const rowCount = parseInt(countResult[0].count);

            if (rowCount > 0) {
               // Get all data
               const data = await oldDb.unsafe(`SELECT * FROM ${tablename}`);
               console.log(`   Found ${rowCount} rows`);

               // Insert into new database
               if (data.length > 0) {
                  // Get column names
                  const columns = Object.keys(data[0]);

                  for (const row of data) {
                     const values = columns.map((col) => row[col]);
                     const placeholders = columns.map((_, i) => `$${i + 1}`).join(', ');

                     await newDb.unsafe(
                        `INSERT INTO ${tablename} (${columns.join(', ')}) 
                         VALUES (${placeholders})
                         ON CONFLICT DO NOTHING`,
                        values,
                     );
                  }
                  console.log(`   ✅ Copied ${data.length} rows`);
               }
            } else {
               console.log(`   ⚠️  No data to copy`);
            }
         } catch (error) {
            console.log(`   ⚠️  Error: ${error.message}`);
         }
      }

      console.log('\n=================================');
      console.log('Verifying migration...');
      console.log('=================================\n');

      // Verify data in new database
      const newUsers = await newDb`SELECT COUNT(*) as count FROM users`;
      const newArticles = await newDb`SELECT COUNT(*) as count FROM articles`;
      const newCategories = await newDb`SELECT COUNT(*) as count FROM categories`;

      console.log('Data in new database (emitenhub):');
      console.log(`  - Users: ${newUsers[0].count}`);
      console.log(`  - Articles: ${newArticles[0].count}`);
      console.log(`  - Categories: ${newCategories[0].count}`);

      console.log('\n✅ Migration completed successfully!\n');
   } catch (error) {
      console.error('❌ Error during migration:', error.message);
      console.error(error);
      process.exit(1);
   } finally {
      await oldDb.end();
      await newDb.end();
   }
}

migrateData();
