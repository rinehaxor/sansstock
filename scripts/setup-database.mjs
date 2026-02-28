// Migration Runner Script
// Run migrations to setup database tables and admin user

import postgres from 'postgres';
import bcrypt from 'bcrypt';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Get DATABASE_URL from .env or use default
const DATABASE_URL = process.env.DATABASE_URL || 'postgresql://postgres:root@localhost:5432/emitenhub';

const sql = postgres(DATABASE_URL);

async function runMigration(filename) {
   console.log(`\n📝 Running migration: ${filename}`);
   const filePath = path.join(__dirname, '..', 'src', 'db', 'migrations', filename);
   const sqlContent = await fs.readFile(filePath, 'utf-8');

   try {
      await sql.unsafe(sqlContent);
      console.log(`✅ Migration completed: ${filename}`);
   } catch (error) {
      console.error(`❌ Error in migration ${filename}:`, error.message);
      throw error;
   }
}

async function createAdminUser() {
   console.log('\n👤 Creating admin user...');

   // Prompt for admin credentials
   const email = process.env.ADMIN_EMAIL || 'admin@emitenhub.com';
   const password = process.env.ADMIN_PASSWORD || '2133qwe1'; // Change this!
   const name = process.env.ADMIN_NAME || 'Admin EmitenHub';

   console.log(`   Email: ${email}`);
   console.log(`   Password: ${password} (CHANGE THIS IN PRODUCTION!)`);
   console.log(`   Name: ${name}`);

   // Hash password
   const passwordHash = await bcrypt.hash(password, 10);

   // Insert user
   try {
      await sql`
      INSERT INTO users (email, password_hash, name, role, is_active)
      VALUES (${email.toLowerCase()}, ${passwordHash}, ${name}, 'admin', true)
      ON CONFLICT (email) DO UPDATE 
      SET password_hash = ${passwordHash}, 
          name = ${name},
          updated_at = NOW()
    `;
      console.log('✅ Admin user created/updated successfully!');
   } catch (error) {
      console.error('❌ Error creating admin user:', error.message);
      throw error;
   }
}

async function main() {
   console.log('🚀 Starting database setup...\n');
   console.log(`📊 Database: ${DATABASE_URL.replace(/:[^:@]*@/, ':****@')}`);

   try {
      // Test connection
      console.log('\n🔌 Testing database connection...');
      const result = await sql`SELECT NOW() as now, current_database() as db`;
      console.log(`✅ Connected to database: ${result[0].db}`);

      // Run migrations
      console.log('\n📦 Running migrations...');
      const migrations = ['002_create_users_sessions.sql', '004_missing_tables.sql', '005_add_archived_status.sql'];
      for (const migration of migrations) {
         await runMigration(migration);
      }

      // Create admin user
      await createAdminUser();

      // Verify
      console.log('\n✨ Verifying setup...');
      const users = await sql`SELECT email, name, role, created_at FROM users`;
      const sessions = await sql`SELECT COUNT(*) as count FROM sessions`;

      console.log(`   Users in database: ${users.length}`);
      console.log(`   Sessions in database: ${sessions[0].count}`);

      if (users.length > 0) {
         console.log('\n📋 Admin users:');
         users.forEach((user) => {
            console.log(`   - ${user.email} (${user.name}) - ${user.role}`);
         });
      }

      console.log('\n🎉 Database setup complete!');
      console.log('\n📝 Next steps:');
      console.log('   1. Try logging in at /dashboard');
      console.log(`   2. Email: ${users[0]?.email || 'admin@emitenhub.com'}`);
      console.log('   3. Password: (the one you set in ADMIN_PASSWORD env or default admin123)');
      console.log('\n⚠️  IMPORTANT: Change the default password in production!');
   } catch (error) {
      console.error('\n❌ Setup failed:', error);
      process.exit(1);
   } finally {
      await sql.end();
   }
}

main();
