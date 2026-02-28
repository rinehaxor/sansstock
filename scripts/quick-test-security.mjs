// Quick test untuk verify security implementations
// Run: node scripts/quick-test-security.mjs

import http from 'http';

console.log('\n🧪 Testing Security Implementations...\n');

// Test 1: Server is running
function testServerRunning() {
   return new Promise((resolve) => {
      const req = http.get('http://localhost:4321/dashboard', (res) => {
         console.log('✅ Server is running');
         console.log(`   Status: ${res.statusCode}`);
         console.log(`   Headers: ${Object.keys(res.headers).length} headers\n`);

         // Check for security headers (only in production)
         if (process.env.NODE_ENV === 'production') {
            console.log('Security Headers (Production):');
            console.log(`   X-Content-Type-Options: ${res.headers['x-content-type-options'] || '❌ Missing'}`);
            console.log(`   X-Frame-Options: ${res.headers['x-frame-options'] || '❌ Missing'}`);
            console.log(`   Strict-Transport-Security: ${res.headers['strict-transport-security'] || '❌ Missing'}`);
         } else {
            console.log('ℹ️  Security headers only active in production mode');
         }

         res.resume();
         resolve(true);
      });

      req.on('error', (err) => {
         console.log('❌ Server not running:', err.message);
         resolve(false);
      });
   });
}

// Test 2: Login endpoint responds
function testLoginEndpoint() {
   return new Promise((resolve) => {
      const data = JSON.stringify({
         email: 'nonexistent@test.com',
         password: 'wrongpassword',
      });

      const options = {
         hostname: 'localhost',
         port: 4321,
         path: '/api/auth/login',
         method: 'POST',
         headers: {
            'Content-Type': 'application/json',
            'Content-Length': data.length,
         },
      };

      const req = http.request(options, (res) => {
         let body = '';

         res.on('data', (chunk) => {
            body += chunk;
         });

         res.on('end', () => {
            console.log('✅ Login endpoint responds');
            console.log(`   Status: ${res.statusCode}`);

            try {
               const response = JSON.parse(body);
               console.log(`   Response: ${response.error || response.success}`);

               // Check if it's rate limited
               if (res.statusCode === 429) {
                  console.log('   ⚠️  Rate limited! (This is good - protection working)');
               }

               // Check if it's CSRF error
               if (res.statusCode === 403 && body.includes('CSRF')) {
                  console.log('   ⚠️  CSRF protection active! (This is good)');
                  console.log('   💡 Note: Frontend needs to send CSRF token');
               }
            } catch (e) {
               console.log(`   Response: ${body}`);
            }

            console.log('');
            resolve(true);
         });
      });

      req.on('error', (err) => {
         console.log('❌ Login endpoint error:', err.message);
         resolve(false);
      });

      req.write(data);
      req.end();
   });
}

// Run tests
async function runTests() {
   const serverOk = await testServerRunning();

   if (serverOk) {
      await testLoginEndpoint();
   }

   console.log('=================================');
   console.log('Quick Test Summary');
   console.log('=================================\n');

   if (serverOk) {
      console.log('✅ Basic functionality working\n');
      console.log('📋 Manual tests still needed:');
      console.log('   1. Test rate limiting (try 6 failed logins)');
      console.log('   2. Test actual login with correct credentials');
      console.log('   3. Test CSRF token (check browser network tab)');
      console.log('   4. Test in production for security headers\n');
   } else {
      console.log('❌ Server not running\n');
      console.log('Start server with: npm run dev\n');
   }
}

runTests();
