#!/usr/bin/env node

// Integration test for Image Compare V2
const http = require('http');

function makeRequest(path, method = 'GET', data = null) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'localhost',
      port: 3000,
      path: path,
      method: method,
      headers: {
        'Content-Type': 'application/json',
      }
    };

    const req = http.request(options, (res) => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => {
        try {
          const response = JSON.parse(body);
          resolve({ status: res.statusCode, data: response });
        } catch (e) {
          resolve({ status: res.statusCode, data: body });
        }
      });
    });

    req.on('error', reject);

    if (data) {
      req.write(JSON.stringify(data));
    }

    req.end();
  });
}

async function runTests() {
  console.log('🚀 Starting Image Compare V2 Integration Tests\n');

  const tests = [
    {
      name: 'Settings API',
      test: async () => {
        const result = await makeRequest('/api/settings');
        return result.status === 200 && result.data.sourcePath;
      }
    },
    {
      name: 'Scores API (count)',
      test: async () => {
        const result = await makeRequest('/api/scores');
        return result.status === 200 && Object.keys(result.data).length > 30000;
      }
    },
    {
      name: 'Images API (pagination)',
      test: async () => {
        const result = await makeRequest('/api/images-filtered?limit=10');
        return result.status === 200 && result.data.images && result.data.images.length === 10;
      }
    },
    {
      name: 'Results API (scored images)',
      test: async () => {
        const result = await makeRequest('/api/results');
        return result.status === 200 && result.data.results && result.data.results.length > 1000;
      }
    },
    {
      name: 'Comparison Images API',
      test: async () => {
        const result = await makeRequest('/api/comparison-images');
        return result.status === 200 && result.data.images && result.data.images.length === 2;
      }
    },
    {
      name: 'Metadata Extraction',
      test: async () => {
        const result = await makeRequest('/api/image-metadata?path=/media/ai/Lexar/Other/Gen/incoming/output/base_img/00020-3690904707.png');
        return result.status === 200 && result.data.prompt && result.data.prompt.includes('lora');
      }
    },
    {
      name: 'Queue Status API',
      test: async () => {
        const result = await makeRequest('/api/queue-status');
        return result.status === 200 && result.data.queueLength !== undefined;
      }
    },
    {
      name: 'SD Models API (proxy test)',
      test: async () => {
        const result = await makeRequest('/api/sd-proxy/sd-models');
        return result.status === 200 && Array.isArray(result.data);
      }
    }
  ];

  let passed = 0;
  let failed = 0;

  for (const { name, test } of tests) {
    try {
      const success = await test();
      if (success) {
        console.log(`✅ ${name}`);
        passed++;
      } else {
        console.log(`❌ ${name} - Test failed`);
        failed++;
      }
    } catch (error) {
      console.log(`❌ ${name} - Error: ${error.message}`);
      failed++;
    }
  }

  console.log(`\n📊 Test Results:`);
  console.log(`   ✅ Passed: ${passed}`);
  console.log(`   ❌ Failed: ${failed}`);
  console.log(`   📈 Success Rate: ${Math.round((passed / (passed + failed)) * 100)}%`);

  if (failed === 0) {
    console.log('\n🎉 All tests passed! The application is working correctly.');
    console.log('\n🔗 Access the application at:');
    console.log('   Frontend: http://localhost:5173');
    console.log('   Backend:  http://localhost:3000');
  } else {
    console.log('\n⚠️  Some tests failed. Check the error messages above.');
  }
}

runTests().catch(console.error);