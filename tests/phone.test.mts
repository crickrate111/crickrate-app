import assert from 'node:assert/strict';
import { toE164, formatPhone } from '../src/lib/phone.ts';
const ok = {'98765 43210':'+919876543210','098765-43210':'+919876543210','919876543210':'+919876543210','+91 98765 43210':'+919876543210','0091 98765 43210':'+919876543210','+44 7700 900123':'+447700900123'};
for (const [i,o] of Object.entries(ok)) assert.equal(toE164(i), o, i);
for (const bad of ['12345','5876543210','abc','']) assert.equal(toE164(bad), null, bad);
assert.equal(formatPhone('+919876543210'), '+91 98765 43210');

