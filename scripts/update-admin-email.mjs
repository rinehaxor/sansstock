// Script to update admin email in PostgreSQL
// Usage: node scripts/update-admin-email.mjs

import postgres from 'postgres';
import { config } from 'dotenv';

// Load environment variables
config();

const sql = postgres(process.env.DATABASE_URL, {
   max: 1,
});

async function updateAdminEmail() {
   try {
      console.log('\n=================================');
      console.log('Updating Admin Email');
      console.log('=================================\n');

      const oldEmail = 'admin@emitenhub.com';
      const newEmail = 'fionaolivia177@gmail.com';

      // Check if user exists
      const existingUsers = await sql`
         SELECT id, email, name, role 
         FROM users 
         WHERE email = ${oldEmail}
      `;

      if (existingUsers.length === 0) {
         console.error(`❌ User with email ${oldEmail} not found!`);
         console.log('\nLet me check what users exist...\n');

         const allUsers = await sql`SELECT id, email, name, role FROM users`;
         console.log('Existing users:');
         allUsers.forEach((user) => {
            console.log(`  - ID: ${user.id}, Email: ${user.email}, Name: ${user.name}, Role: ${user.role}`);
         });

         process.exit(1);
      }

      console.log(`Found user: ${existingUsers[0].name} (${existingUsers[0].email})`);
      console.log(`Updating email to: ${newEmail}...\n`);

      // Update email
      const result = await sql`
         UPDATE users
         SET email = ${newEmail},
             updated_at = NOW()
         WHERE email = ${oldEmail}
         RETURNING id, email, name, role
      `;

      if (result.length > 0) {
         console.log('✅ Email updated successfully!');
         console.log('\nUpdated user:');
         console.log(`  - ID: ${result[0].id}`);
         console.log(`  - Email: ${result[0].email}`);
         console.log(`  - Name: ${result[0].name}`);
         console.log(`  - Role: ${result[0].role}`);
      } else {
         console.error('❌ Failed to update email');
      }

      console.log('\n=================================\n');
   } catch (error) {
      console.error('❌ Error updating admin email:', error);
      process.exit(1);
   } finally {
      await sql.end();
   }
}

updateAdminEmail();
