// Script to generate bcrypt password hash for admin user
// Usage: node scripts/generate-password-hash.js "your-password-here"

const bcrypt = require('bcrypt');

const password = process.argv[2];

if (!password) {
   console.error('Usage: node scripts/generate-password-hash.js "your-password"');
   process.exit(1);
}

bcrypt
   .hash(password, 10)
   .then((hash) => {
      console.log('\n=================================');
      console.log('Password Hash Generated!');
      console.log('=================================');
      console.log('\nPassword:', password);
      console.log('\nHash:', hash);
      console.log('\nUse this hash in your SQL migration or seed script.');
      console.log('\n=================================\n');
   })
   .catch((error) => {
      console.error('Error generating hash:', error);
      process.exit(1);
   });
