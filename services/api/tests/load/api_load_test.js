import http from 'k6/http';
import { check, sleep, group } from 'k6';
import { Rate, Trend } from 'k6/metrics';

// Custom metrics
const errorRate = new Rate('errors');
const blocksDuration = new Trend('blocks_duration');
const transactionsDuration = new Trend('transactions_duration');
const stealthDuration = new Trend('stealth_duration');

export const options = {
  stages: [
    { duration: '30s', target: 50 },   // Ramp up to 50 users
    { duration: '1m', target: 100 },   // Stay at 100 users
    { duration: '30s', target: 200 },  // Spike to 200
    { duration: '1m', target: 100 },   // Back to normal
    { duration: '30s', target: 0 },    // Ramp down
  ],
  thresholds: {
    http_req_duration: ['p(95)<200'],   // 95% of requests under 200ms
    errors: ['rate<0.01'],               // Error rate under 1%
    blocks_duration: ['p(95)<100'],      // Block endpoints under 100ms
    transactions_duration: ['p(95)<200'], // Transaction endpoints under 200ms
    stealth_duration: ['p(95)<300'],     // Stealth endpoints under 300ms
  },
};

const BASE_URL = __ENV.API_URL || 'http://localhost:8080';

// Sample data for testing (in production, use real data)
const BLOCK_HASHES = [
  'abcd1234567890abcd1234567890abcd1234567890abcd1234567890abcd1234',
  '1234abcd567890ef1234abcd567890ef1234abcd567890ef1234abcd567890ef',
  '5678efab90cd12345678efab90cd12345678efab90cd12345678efab90cd1234',
];

const TX_IDS = [
  'tx1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcd',
  'tx567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef12',
  'txabcdef1234567890abcdef1234567890abcdef1234567890abcdef12345678',
];

const ADDRESSES = [
  'kaspatest:qz7wd9qj8jkk5ym3nvdxf7a6yey9gxf0sqa0jjkqjcf9rmvdjk0c9hrkw4fj',
];

export default function () {
  group('Block Endpoints', () => {
    // GET /blocks (list)
    {
      const res = http.get(`${BASE_URL}/blocks?limit=10`);
      const success = check(res, {
        'blocks list: status 200': (r) => r.status === 200,
        'blocks list: has data': (r) => {
          try {
            const body = JSON.parse(r.body);
            return Array.isArray(body);
          } catch {
            return false;
          }
        },
      });
      errorRate.add(!success);
      blocksDuration.add(res.timings.duration);
    }

    sleep(0.1);

    // GET /blocks/:hash
    {
      const hash = BLOCK_HASHES[Math.floor(Math.random() * BLOCK_HASHES.length)];
      const res = http.get(`${BASE_URL}/blocks/${hash}`);
      // May return 404 if block doesn't exist, that's OK for load testing
      const success = check(res, {
        'block by hash: valid response': (r) => r.status === 200 || r.status === 404,
      });
      errorRate.add(!success);
      blocksDuration.add(res.timings.duration);
    }
  });

  sleep(0.2);

  group('Transaction Endpoints', () => {
    // GET /transactions/:id
    {
      const txid = TX_IDS[Math.floor(Math.random() * TX_IDS.length)];
      const res = http.get(`${BASE_URL}/transactions/${txid}?resolve_previous_outpoints=light`);
      const success = check(res, {
        'transaction: valid response': (r) => r.status === 200 || r.status === 404,
      });
      errorRate.add(!success);
      transactionsDuration.add(res.timings.duration);
    }
  });

  sleep(0.2);

  group('Stealth Endpoints', () => {
    // GET /stealth/scan
    {
      const viewTag = Math.floor(Math.random() * 256);
      const res = http.get(`${BASE_URL}/stealth/scan?view_tag=${viewTag}&limit=100`);
      const success = check(res, {
        'stealth scan: status 200': (r) => r.status === 200,
        'stealth scan: has outputs': (r) => {
          try {
            const body = JSON.parse(r.body);
            return body.outputs !== undefined;
          } catch {
            return false;
          }
        },
      });
      errorRate.add(!success);
      stealthDuration.add(res.timings.duration);
    }

    sleep(0.1);

    // GET /stealth/outputs
    {
      const res = http.get(`${BASE_URL}/stealth/outputs?limit=50`);
      const success = check(res, {
        'stealth outputs: status 200': (r) => r.status === 200,
      });
      errorRate.add(!success);
      stealthDuration.add(res.timings.duration);
    }
  });

  sleep(0.2);

  group('Info Endpoints', () => {
    // GET /info/blockdag
    {
      const res = http.get(`${BASE_URL}/info/blockdag`);
      const success = check(res, {
        'blockdag info: status 200': (r) => r.status === 200,
      });
      errorRate.add(!success);
    }

    // GET /info/coinsupply
    {
      const res = http.get(`${BASE_URL}/info/coinsupply`);
      const success = check(res, {
        'coinsupply: status 200': (r) => r.status === 200,
      });
      errorRate.add(!success);
    }

    // GET /ping
    {
      const res = http.get(`${BASE_URL}/ping`);
      const success = check(res, {
        'ping: status 200': (r) => r.status === 200,
      });
      errorRate.add(!success);
    }
  });

  sleep(0.5);
}

// Separate scenario for sustained load
export function sustainedLoad() {
  // Simple sustained load test
  const endpoints = [
    '/ping',
    '/info/blockdag',
    '/info/coinsupply',
    '/blocks?limit=10',
  ];

  for (const endpoint of endpoints) {
    const res = http.get(`${BASE_URL}${endpoint}`);
    check(res, {
      'sustained: status 200': (r) => r.status === 200,
    });
    sleep(0.1);
  }
}
