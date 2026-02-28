// Quick test script for login endpoint
// Usage: node scripts/test-login.mjs

async function testLogin() {
   console.log('🧪 Testing Login Endpoint...\n');

   const loginData = {
      email: 'admin@emitenhub.com',
      password: '2133qwe1',
   };

   console.log('📤 POST /api/auth/login');
   console.log('   Email:', loginData.email);
   console.log('   Password:', '***' + loginData.password.slice(-4));

   try {
      const response = await fetch('http://localhost:4321/api/auth/login', {
         method: 'POST',
         headers: {
            'Content-Type': 'application/json',
         },
         body: JSON.stringify(loginData),
      });

      console.log('\n📥 Response Status:', response.status, response.statusText);

      const data = await response.json();
      console.log('📦 Response Body:', JSON.stringify(data, null, 2));

      // Check for session cookie
      const cookies = response.headers.get('set-cookie');
      if (cookies) {
         console.log('\n🍪 Cookies Set:');
         console.log('  ', cookies);

         // Check if session_id cookie exists
         if (cookies.includes('session_id')) {
            console.log('\n✅ Session cookie created successfully!');
         } else {
            console.log('\n⚠️  No session_id cookie found');
         }
      } else {
         console.log('\n⚠️  No cookies in response');
      }

      if (response.ok) {
         console.log('\n🎉 Login test PASSED!');
         console.log('   User:', data.user?.email);
         console.log('   Role:', data.user?.role);
      } else {
         console.log('\n❌ Login test FAILED!');
         console.log('   Error:', data.error);
      }
   } catch (error) {
      console.error('\n❌ Request failed:', error.message);
      console.error('\n💡 Make sure dev server is running: npm run dev');
   }
}

// Test wrong password
async function testWrongPassword() {
   console.log('\n\n🧪 Testing Wrong Password...\n');

   const loginData = {
      email: 'admin@emitenhub.com',
      password: 'wrongpassword',
   };

   try {
      const response = await fetch('http://localhost:4321/api/auth/login', {
         method: 'POST',
         headers: {
            'Content-Type': 'application/json',
         },
         body: JSON.stringify(loginData),
      });

      const data = await response.json();

      if (response.status === 401 && data.error) {
         console.log('✅ Wrong password correctly rejected!');
         console.log('   Error:', data.error);
      } else {
         console.log('❌ Should have rejected wrong password');
      }
   } catch (error) {
      console.error('❌ Request failed:', error.message);
   }
}

async function main() {
   await testLogin();
   await testWrongPassword();
}

main();
