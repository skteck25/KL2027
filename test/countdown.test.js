import assert from 'node:assert/strict';
import { parts, TARGET } from '../src/countdown.js';

assert.equal(TARGET, Date.UTC(2026, 11, 31, 16, 0, 0)); // 00:00 MYT = 16:00 UTC the day before
assert.deepEqual(parts(1000), { d: 0, h: 0, m: 0, s: 1 });
assert.deepEqual(parts(999), { d: 0, h: 0, m: 0, s: 0 });
assert.deepEqual(parts(86400e3 + 3600e3 + 60e3 + 1e3), { d: 1, h: 1, m: 1, s: 1 });
assert.equal(parts(0), null);
assert.equal(parts(-5), null);
console.log('countdown ok');
