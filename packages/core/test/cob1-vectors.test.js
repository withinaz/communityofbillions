import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import {
  CanonicalizationError,
  ExpiredError,
  SignatureError,
  ValidationError,
  assertAgentId,
  canonicalize,
  compareAmounts,
  matchReceipt,
  parseAmountToBaseUnits,
  verifyEnvelope,
} from '../src/index.js';

const SUITE_PATH = new URL('../../../spec/test-vectors/cob1/v1.json', import.meta.url);
const suite = JSON.parse(readFileSync(SUITE_PATH, 'utf8'));

/**
 * Every operation the runner knows. Kept explicit so a vector naming a typo fails instead of
 * silently doing nothing, and so a new operation cannot land without a runner branch.
 *
 * @type {readonly string[]}
 */
const OPERATIONS = Object.freeze([
  'canonicalize',
  'validate-agent-id',
  'validate-amount',
  'compare-amounts',
  'match-receipt',
  'verify-envelope',
]);

/**
 * The failure codes in COB/1 §8.4. A vector names one; the suite must exercise all of them.
 *
 * @type {readonly string[]}
 */
const PROBLEMS = Object.freeze([
  'INVOICE_MISMATCH',
  'CHAIN_MISMATCH',
  'ASSET_MISMATCH',
  'AMOUNT_MISMATCH',
  'PAYEE_MISMATCH',
  'TXHASH_INVALID',
]);

/**
 * A refusal label is a rule distinction, not a required message. Each label names the error
 * class the specification's rule maps to and a predicate for the reference implementation's
 * diagnostic, so a vector that refuses for the wrong reason still fails.
 *
 * @type {Readonly<Record<string, { error: typeof ValidationError, message: RegExp }>>}
 */
const REFUSALS = Object.freeze({
  'non-finite': {
    error: CanonicalizationError,
    message: /NaN and Infinity have no canonical JSON representation/,
  },
  'unsupported-type': {
    error: CanonicalizationError,
    message: /(undefined has no canonical JSON representation|values cannot be serialised as JSON)/,
  },
  bigint: { error: CanonicalizationError, message: /BigInt has no canonical JSON representation/ },
  circular: { error: CanonicalizationError, message: /circular reference detected/ },
  format: { error: ValidationError, message: /must be a non-negative decimal string/ },
  precision: { error: ValidationError, message: /has more precision than the asset supports/ },
  version: { error: ValidationError, message: /unsupported cob version/ },
  signature: { error: SignatureError, message: /signature does not verify/ },
  expired: { error: ExpiredError, message: /envelope has expired/ },
  'future-dated': { error: ExpiredError, message: /created in the future/ },
  'envelope-shape': { error: ValidationError, message: /envelope must be a plain object/ },
  agent: { error: ValidationError, message: /must look like/ },
  id: { error: ValidationError, message: /id must be a non-empty string/ },
  type: { error: ValidationError, message: /type must be one of/ },
  from: { error: ValidationError, message: /from must look like/ },
  to: { error: ValidationError, message: /to must look like/ },
  instant: { error: ValidationError, message: /must be an RFC 3339 UTC instant/ },
  'expiry-order': { error: ValidationError, message: /expires must be later than created/ },
  nonce: { error: ValidationError, message: /nonce must encode at least 16 bytes/ },
  'nonce-chars': { error: ValidationError, message: /nonce must be unpadded base64url/ },
  body: { error: ValidationError, message: /body must be a plain object/ },
  'sig-shape': { error: ValidationError, message: /sig must be an object with alg, key, and value/ },
  'sig-alg': { error: ValidationError, message: /sig\.alg must be "Ed25519"/ },
  'sig-key': { error: ValidationError, message: /sig\.key must equal from/ },
  'sig-value': { error: ValidationError, message: /sig\.value must decode to exactly 64 bytes/ },
  'sig-value-chars': { error: ValidationError, message: /sig\.value must be unpadded base64url/ },
  'to-mismatch': { error: ValidationError, message: /addressed to a different agent/ },
});

/**
 * Whether an encoded value is the array-hole tag. Holes are skipped while decoding an array;
 * anywhere else the `hole` tag itself throws, which is deliberate.
 *
 * @param {unknown} encoded
 * @returns {boolean}
 */
function isHole(encoded) {
  return (
    encoded !== null &&
    typeof encoded === 'object' &&
    !Array.isArray(encoded) &&
    /** @type {Record<string, unknown>} */ (encoded).$ === 'hole'
  );
}

/**
 * Decode the canonicalisation value encoding documented in spec/test-vectors/README.md.
 *
 * Ordinary JSON is an encoded value. An object with a `$` member is a tag instead, which is how
 * a vector names the values JSON cannot carry (NaN, undefined, bigint, functions, symbols,
 * array holes) and how it builds a cycle (`object`/`array` with an `id`, then `ref`).
 *
 * @param {unknown} encoded
 * @param {Map<string, object>} named objects and arrays already constructed under an `id`
 * @returns {unknown}
 */
function decodeValue(encoded, named) {
  if (Array.isArray(encoded)) {
    const out = new Array(encoded.length);
    for (let i = 0; i < encoded.length; i += 1) {
      if (isHole(encoded[i])) continue;
      out[i] = decodeValue(encoded[i], named);
    }
    return out;
  }
  if (encoded === null || typeof encoded !== 'object') return encoded;

  const object = /** @type {Record<string, unknown>} */ (encoded);
  if (!Object.hasOwn(object, '$')) {
    /** @type {Record<string, unknown>} */
    const out = {};
    for (const [key, member] of Object.entries(object)) out[key] = decodeValue(member, named);
    return out;
  }

  switch (object.$) {
    case 'number':
      switch (object.value) {
        case '-0':
          return -0;
        case 'NaN':
          return Number.NaN;
        case 'Infinity':
          return Number.POSITIVE_INFINITY;
        case '-Infinity':
          return Number.NEGATIVE_INFINITY;
        default:
          throw new Error(`unknown tagged number: ${String(object.value)}`);
      }
    case 'undefined':
      return undefined;
    case 'bigint':
      return BigInt(/** @type {string} */ (object.value));
    case 'function':
      return () => {};
    case 'symbol':
      return Symbol('vector');
    case 'hole':
      throw new Error('array hole outside an array');
    case 'ref': {
      const id = /** @type {string} */ (object.id);
      if (!named.has(id)) throw new Error(`ref to unknown id: ${id}`);
      return named.get(id);
    }
    case 'object': {
      /** @type {Record<string, unknown>} */
      const out = {};
      if (object.id !== undefined) named.set(/** @type {string} */ (object.id), out);
      for (const [key, member] of /** @type {[string, unknown][]} */ (object.members)) {
        out[key] = decodeValue(member, named);
      }
      return out;
    }
    case 'array': {
      const items = /** @type {unknown[]} */ (object.items);
      const out = new Array(items.length);
      if (object.id !== undefined) named.set(/** @type {string} */ (object.id), out);
      for (let i = 0; i < items.length; i += 1) {
        if (isHole(items[i])) continue;
        out[i] = decodeValue(items[i], named);
      }
      return out;
    }
    default:
      throw new Error(`unknown value tag: ${String(object.$)}`);
  }
}

/**
 * @param {string} operation
 * @param {Record<string, unknown>} input
 * @returns {unknown}
 */
function call(operation, input) {
  switch (operation) {
    case 'canonicalize':
      return canonicalize(decodeValue(input.value, new Map()));
    case 'validate-agent-id':
      assertAgentId(input.agentId);
      return null;
    case 'validate-amount':
      parseAmountToBaseUnits(input.amount, input.decimals);
      return null;
    case 'compare-amounts':
      return compareAmounts(input.left, input.right, input.decimals) === 0;
    case 'match-receipt':
      return matchReceipt(input.request, input.receipt);
    case 'verify-envelope': {
      /** @type {{ now: Date, expectTo?: string }} */
      const options = {
        now: input.now === undefined ? new Date() : new Date(/** @type {string} */ (input.now)),
      };
      if (input.expectTo !== undefined) options.expectTo = /** @type {string} */ (input.expectTo);
      return verifyEnvelope(input.envelope, options);
    }
    default:
      throw new Error(`vector names an unknown operation: ${operation}`);
  }
}

/**
 * @param {{ name: string, operation: string, input: Record<string, unknown>, expected: Record<string, unknown> }} vector
 */
function check(vector) {
  const { operation, input, expected } = vector;

  if (expected.outcome === 'refused') {
    assert.throws(() => call(operation, input), (error) => {
      const rule = REFUSALS[/** @type {string} */ (expected.reason)];
      assert.ok(rule, `${vector.name}: unknown refusal reason ${String(expected.reason)}`);
      assert.ok(
        error instanceof rule.error,
        `${vector.name}: expected a ${rule.error.name}, got ${error?.constructor?.name ?? typeof error}`,
      );
      assert.ok(
        rule.message.test(error.message),
        `${vector.name}: refused for a different reason: ${error.message}`,
      );
      return true;
    });
    return;
  }

  const result = call(operation, input);

  switch (expected.outcome) {
    case 'accepted':
      if (operation === 'verify-envelope') {
        assert.equal(
          /** @type {Record<string, unknown>} */ (result).id,
          expected.id,
          `${vector.name}: accepted the wrong envelope`,
        );
      } else {
        assert.equal(result, null);
      }
      return;
    case 'canonical':
      assert.equal(result, expected.canonical);
      return;
    case 'decided':
      assert.equal(result, expected.equal);
      return;
    case 'settled':
      assert.deepEqual(result, { matches: true, problems: [] });
      return;
    case 'mismatched': {
      const { matches, problems } = /** @type {{ matches: boolean, problems: { code: string }[] }} */ (
        result
      );
      assert.equal(matches, false);
      assert.ok(
        problems.some((problem) => problem.code === expected.problem),
        `${vector.name}: expected ${String(expected.problem)}, got ${problems
          .map((problem) => problem.code)
          .join(', ') || 'none'}`,
      );
      return;
    }
    default:
      assert.fail(`${vector.name}: unknown expected outcome ${String(expected.outcome)}`);
  }
}

describe('COB/1 conformance vectors — identity, canonical form, envelope, amounts and receipt matching', () => {
  it('is a cob-conformance-vectors/1 suite for spec/COB-1.md', () => {
    assert.equal(suite.format, 'cob-conformance-vectors/1');
    assert.equal(suite.specification, 'spec/COB-1.md');
    assert.ok(Array.isArray(suite.vectors) && suite.vectors.length > 0);
  });

  it('names an operation the runner implements, in a well-formed vector', () => {
    for (const vector of suite.vectors) {
      assert.equal(typeof vector.name, 'string');
      assert.match(vector.name, /^[a-z0-9]+(?:-[a-z0-9]+)*$/, `bad vector name ${vector.name}`);
      assert.equal(typeof vector.rule, 'string');
      assert.ok(OPERATIONS.includes(vector.operation), `unknown operation in ${vector.name}`);
      assert.ok(vector.input !== null && typeof vector.input === 'object');
      assert.ok(vector.expected !== null && typeof vector.expected === 'object');
    }
  });

  it('uses every operation at least once', () => {
    const used = new Set(suite.vectors.map((vector) => vector.operation));
    assert.deepEqual([...used].sort(), [...OPERATIONS].sort());
  });

  it('uses only refusal reasons the runner can check', () => {
    for (const vector of suite.vectors) {
      if (vector.expected.outcome !== 'refused') continue;
      assert.ok(
        Object.hasOwn(REFUSALS, vector.expected.reason),
        `${vector.name}: unknown refusal reason ${String(vector.expected.reason)}`,
      );
    }
  });

  it('uses only §8.4 failure codes, and covers every one', () => {
    const used = new Set();
    for (const vector of suite.vectors) {
      if (vector.expected.outcome !== 'mismatched') continue;
      assert.ok(
        PROBLEMS.includes(vector.expected.problem),
        `${vector.name}: unknown failure code ${String(vector.expected.problem)}`,
      );
      used.add(vector.expected.problem);
    }
    assert.deepEqual([...used].sort(), [...PROBLEMS].sort());
  });

  it('uses unique vector names', () => {
    const names = suite.vectors.map((vector) => vector.name);
    assert.equal(new Set(names).size, names.length);
  });

  for (const vector of suite.vectors) {
    it(`${vector.rule} ${vector.name}`, () => check(vector));
  }
});
