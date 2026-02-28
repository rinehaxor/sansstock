// Verification script to check migration success
// Usage: node scripts/verify-migration.mjs

import postgres from 'postgres';
import { config } from 'dotenv';

config();

async function verifyMigration() {
   console.log('\n=================================');
   console.log('Database Migration Verification');
   console.log('=================================\n');

   const newDb = postgres('postgresql://postgres:root@localhost:5432/emitenhub', { max: 1 });
   // Note: emitenhub_local sudah direname jadi emitenhub, jadi verification tidak diperlukan lagi
   // const oldDb = postgres('postgresql://postgres:root@localhost:5432/emitenhub_local', { max: 1 });

   try {
      console.log('📊 Comparing data between databases...\n');

      // Check tables exist
      const tables = ['users', 'sessions', 'articles', 'categories', 'tags', 'article_tags', 'authors', 'sources', 'ipo_listings', 'ipo_performance_metrics', 'underwriters', 'ipo_underwriters', 'media_metadata', 'ads', 'settings', 'todos'];

      let allMatch = true;

      for (const table of tables) {
         try {
            const oldCount = await oldDb.unsafe(`SELECT COUNT(*) as count FROM ${table}`);
            const newCount = await newDb.unsafe(`SELECT COUNT(*) as count FROM ${table}`);

            const oldNum = parseInt(oldCount[0].count);
            const newNum = parseInt(newCount[0].count);
            const match = oldNum === newNum;

            const icon = match ? '✅' : '❌';
            console.log(`${icon} ${table.padEnd(30)} Old: ${oldNum}, New: ${newNum}`);

            if (!match) {
               allMatch = false;
            }
         } catch (error) {
            console.log(`⚠️  ${table.padEnd(30)} Error: ${error.message}`);
            allMatch = false;
         }
      }

      console.log('\n=================================');
      console.log('Admin User Check');
      console.log('=================================\n');

      const newAdmin = await newDb`SELECT id, email, name, role FROM users WHERE role = 'admin'`;

      if (newAdmin.length > 0) {
         newAdmin.forEach((admin) => {
            console.log(`✅ Admin User:`);
            console.log(`   ID: ${admin.id}`);
            console.log(`   Email: ${admin.email}`);
            console.log(`   Name: ${admin.name}`);
            console.log(`   Role: ${admin.role}`);
         });

         if (newAdmin[0].email === 'fionaolivia177@gmail.com') {
            console.log('\n✅ Email admin sudah benar: fionaolivia177@gmail.com');
         } else {
            console.log(`\n⚠️  Email admin: ${newAdmin[0].email} (expected: fionaolivia177@gmail.com)`);
         }
      } else {
         console.log('❌ Admin user tidak ditemukan!');
         allMatch = false;
      }

      console.log('\n=================================');
      console.log('Overall Status');
      console.log('=================================\n');

      if (allMatch) {
         console.log('🎉 ✅ Migration SUCCESSFUL!');
         console.log('\nAll tables have matching row counts.');
         console.log('Admin email is correct.');
         console.log('\nYou can now:');
         console.log('1. Run: npm run dev');
         console.log('2. Login with email: fionaolivia177@gmail.com');
         console.log('3. (Optional) Drop old database: DROP DATABASE emitenhub_local;');
      } else {
         console.log('⚠️  Migration INCOMPLETE or FAILED');
         console.log('\nSome tables have mismatched counts or errors.');
         console.log('Please check the migration steps again.');
      }

      console.log('\n=================================\n');
   } catch (error) {
      console.error('❌ Error during verification:', error.message);

      if (error.message.includes('does not exist')) {
         console.log('\n💡 Database "emitenhub" mungkin masih kosong.');
         console.log('Silakan ikuti langkah migrasi di database-migration-guide.md');
      }

      process.exit(1);
   } finally {
      await oldDb.end();
      await newDb.end();
   }
}

verifyMigration();
