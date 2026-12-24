# Conformance test vectors

Machine-readable vectors for testing an implementation of COB/1 and its extensions against the
specification rather than against the reference implementation.

This directory holds the conformance vectors of issue
[#5](https://github.com/withinaz/communityofbillions/issues/5). It covers `cob.a2a` and the COB/1
identity, canonicalisation, envelope, amount and receipt-matching rules.

## Files

| Path | Covers | Status |
| --- | --- | --- |
| `a2a/v1.json` | `spec/COB-A2A.md` §3–§7: declaration, message preconditions, the accept/`to` check, activation and echo | partial, see below |
| `cob1/v1.json` | `spec/COB-1.md` §2, §3, §4.3, §5, §8.1 and §8.4: agent ids, canonical form, envelope verification, amounts, receipt matching | partial, see below |

## Format `cob-conformance-vectors/1`

A file is one JSON object:

```json
{
  "format": "cob-conformance-vectors/1",
  "specification": "spec/COB-A2A.md",
  "extension": "https://github.com/withinaz/communityofbillions/a2a/cob/v1",
  "provenance": "why these vectors can be trusted to describe the rules",
  "vectors": [
    {
      "name": "stable, unique, lower-kebab-case",
      "rule": "§6.2",
      "operation": "is-active",
      "input": { "header": null, "options": { "declared": true } },
      "expected": { "outcome": "decided", "active": false }
    }
  ]
}
```

- `name` identifies the vector in a test report and **MUST** be unique within the file.
- `rule` cites the section of `specification` the vector checks.
- `operation` selects what to run. The operations below name behaviour, not a function of any one
  language.
- `input` and `expected` are operation-specific.

### Operations

| Operation | Input | Accepted / decided result |
| --- | --- | --- |
| `validate-declaration` | `{ extension }` — an Agent Card `AgentExtension` | `{"outcome":"accepted","agent":"cob:agent:…"}` |
| `parse-extensions` | `{ header }` — an `A2A-Extensions` value | `{"outcome":"parsed","names":[…]}` |
| `with-activation` | `{ header }` | `{"outcome":"header","names":[…]}` |
| `is-active` | `{ header, options }` | `{"outcome":"decided","active":true|false}` |
| `assert-echo` | `{ header }` | `{"outcome":"accepted"}` |
| `read-envelope` | `{ message, options }` | `{"outcome":"accepted","id":"env_…"}` |
| `read-payment-status` | `{ message }` | `{"outcome":"status","status":"settled"}`, or `null` for an ignored annotation |
| `check-payment-status` | `{ message, envelope }` | `{"outcome":"checked","status":"settled","contradiction":false}` |
| `canonicalize` | `{ value }` — a value in the encoding below | `{"outcome":"canonical","canonical":"…"}` or a refusal |
| `validate-agent-id` | `{ agentId }` | `{"outcome":"accepted"}` or a refusal |
| `verify-envelope` | `{ envelope, now, expectTo? }` | `{"outcome":"accepted","id":"env_…"}` or a refusal |
| `validate-amount` | `{ amount, decimals }` | `{"outcome":"accepted"}` or a refusal |
| `compare-amounts` | `{ left, right, decimals }` | `{"outcome":"decided","equal":true|false}` |
| `match-receipt` | `{ request, receipt }` | `{"outcome":"settled"}`, or `{"outcome":"mismatched","problem":"CODE"}` |

`names` is an **unordered** set with multiplicity. An implementation may format the header with any
spacing or order; the vector checks *which* extension names it carries and whether one is repeated,
not the exact string. In `with-activation`, the result MUST contain every name the input carried and
MUST contain the `cob.a2a` URI exactly once.

`read-envelope`'s `options` is passed to the receiver. A vector may include `now` as an RFC 3339
string; the runner converts it to a `Date` so that an accepted fixture's expiry does not depend on
when the suite runs. A vector without `now` is checked against the wall clock and must not depend on
it.

`verify-envelope` takes `now` at the top level, with the same conversion. The accepted fixture pins
it inside the envelope's validity window; the expired and future-dated vectors use the same signed
envelope with the clock moved past one end of that window, so those vectors differ from the accepted
one only in time, not in bytes. The structural vectors are that same public envelope with one member
malformed, so the signature would fail too: §4.3's order is what makes each of them a statement about
the structural rule rather than about the signature.

`expectTo` is optional. When it is present the verifier is the addressed recipient, so §4.3 step 9
applies: the envelope's `to` MUST equal it. One vector accepts the fixture addressed to the verifier
and one refuses it when `expectTo` names another valid agent. Those two pin the `to` check at the
COB/1 layer rather than borrowing the A2A accept path for it.

For `check-payment-status`, `contradiction` says whether §7's non-contradiction rule was broken; the
problem's own code and message are implementation-defined, because §7 requires a report but does not
name a diagnostic. The `envelope` in these vectors carries only `type`: the rule depends on the
message type, not on envelope validity, and a receiver must still pass an envelope it has already
verified. The accepted-read gap below is where that verification belongs.

### Value encoding for `canonicalize`

`input.value` is a JSON value standing for the value to canonicalise. Ordinary JSON is itself.
The §3 values JSON cannot express are written as tag objects: an object with a `$` member is
always a tag, never a plain object.

| Encoded value | Decodes to |
| --- | --- |
| `{"$": "number", "value": "-0"}` | negative zero; `"NaN"`, `"Infinity"` and `"-Infinity"` are the other allowed `value` strings |
| `{"$": "undefined"}` | `undefined` |
| `{"$": "bigint", "value": "10"}` | `BigInt("10")` |
| `{"$": "function"}` | a function |
| `{"$": "symbol"}` | a symbol |
| `{"$": "hole"}` | an array hole; valid only as an element of an array |
| `{"$": "object", "id"?: "a", "members": [["key", <encoded>], ...]}` | a plain object; used for a literal `$` key or to name a node for a reference |
| `{"$": "array", "id"?: "a", "items": [<encoded>, ...]}` | an array; used to name an array or give it a hole |
| `{"$": "ref", "id": "a"}` | the object or array already constructed under `id`; a reference to an enclosing node builds a cycle |

A named node is registered before its members are decoded, so a `ref` may point at an enclosing
`object`/`array` (a cycle) or at a previously constructed named node (a shared value). The runner
refuses an unknown tag, an unknown `ref`, and a `hole` outside an array, so a typo in a vector
fails rather than decoding to a different value.

`expected.canonical` is the exact string the canonicaliser returns. The four refusal labels are
`non-finite` (NaN or ±Infinity), `unsupported-type` (`undefined`, a function or a symbol),
`bigint`, and `circular`.

A refusal is written as:

```json
{ "outcome": "refused", "reason": "required" }
```

`reason` is a stable label for the rule that refused, not a required error message. Implementations
should map their own diagnostics to these labels:

| Reason | What was refused |
| --- | --- |
| `non-finite` | `canonicalize` received `NaN`, `Infinity` or `-Infinity` |
| `unsupported-type` | `canonicalize` received `undefined`, a function or a symbol |
| `bigint` | `canonicalize` received a bigint |
| `circular` | `canonicalize` received a circular reference |
| `extension-not-object` | the declaration is not a JSON object |
| `required` | `required` is present and not `false` |
| `uri` | `uri` is absent or is not this extension's URI |
| `params` | `params` is not an object |
| `agent` | `params.agent`, the reader's own agent id, or a `validate-agent-id` input is not a well-formed COB agent id |
| `header-not-string` | a header argument is neither absent nor a string |
| `options-not-object` | the options argument is not an object |
| `extension-uri-missing` | the message does not list the extension URI in `extensions` |
| `metadata-not-object` | the message's `metadata` is not an object |
| `envelope-not-object` | `metadata["cob.envelope"]` is not an object |
| `not-echoed` | the response does not name the extension URI |
| `to-mismatch` | the envelope's `to` is not the receiver's declared agent id |
| `version` | `cob` is not `"1"` |
| `envelope-shape` | the envelope is not a plain JSON object |
| `id` | `id` is absent, not a string, empty, or longer than 128 characters |
| `type` | `type` is not a registered message type |
| `from` | `from` is not a well-formed COB agent id |
| `to` | `to` is not a well-formed COB agent id |
| `instant` | `created` or `expires` is not an RFC 3339 UTC instant, including a date or time that does not exist |
| `expiry-order` | `expires` is not later than `created` |
| `nonce` | `nonce` is unpadded base64url but decodes to fewer than 16 bytes |
| `nonce-chars` | `nonce` is not unpadded base64url |
| `body` | `body` is not a plain object |
| `sig-shape` | `sig` is absent or is not an object |
| `sig-alg` | `sig.alg` is not `"Ed25519"` |
| `sig-key` | `sig.key` does not equal `from` |
| `sig-value` | `sig.value` is unpadded base64url but does not decode to 64 bytes |
| `sig-value-chars` | `sig.value` is not unpadded base64url |
| `signature` | the signature does not verify against `from` |
| `expired` | `expires` is at or before the verified clock |
| `future-dated` | `created` is after the verified clock plus the skew allowance |
| `format` | an amount is not a decimal string matching §8.1 |
| `precision` | an amount has more fractional digits than the asset supports |

For `match-receipt`, `problem` is one of the failure codes in COB/1 §8.4 (`INVOICE_MISMATCH`,
`CHAIN_MISMATCH`, `ASSET_MISMATCH`, `AMOUNT_MISMATCH`, `PAYEE_MISMATCH`, `TXHASH_INVALID`), not an
error message. Each vector has exactly one failure, so the suite does not turn §8.4's **SHOULD**
report every failure into a conformance requirement.

## Provenance

Each file records the specification its vectors were written from: `a2a/v1.json` from
`spec/COB-A2A.md`, `cob1/v1.json` from `spec/COB-1.md` §2, §3, §4.3, §5 and §8. They were not exported from
`packages/core`, and a vector that merely recorded what the implementation happens to do would not be
accepted. The Node runners in `packages/core/test/` demonstrate that the reference implementation
passes them; that is a check on the implementation, not the source of the vectors.

The two signed fixtures are the exception that needs signed bytes. Each was signed once over the
canonical form; the private half was then discarded, and the vectors pin the clock. The
`read-envelope` fixture asserts the A2A-level accept path and the `to` check, not the signature rule.
The `verify-envelope` fixture pins the COB/1 signature and expiry rules; the tampered, expired and
future-dated vectors are that same public envelope with one field changed or the clock moved, and the
structural vectors are it with one member malformed. Both fixtures are fixed public artifacts, not
keys anyone can reuse.

## Scope

### `a2a/v1.json`

Covered:

- §4: `required` absent or `false`, the exact URI, `params.agent`, unknown `params` keys.
- §5: the message-level precondition that `extensions` names the URI and `cob.envelope` is an object.
- §3: a signed envelope addressed to the receiver's declared `params.agent` is accepted; the same
  envelope addressed to another agent is refused.
- §6.1: the comma-separated request header, preserving other extensions, no duplicate URI.
- §6.2: activation requires both the server's declaration and the request header.
- §6.4: the response echo.
- §7: the six `cob.payment.status` values; absent, unknown, non-string and local-only `draft`
  annotations are ignored; a receipt annotated `requested`, `authorized`, `failed` or `expired`
  contradicts it, while `submitted` and `settled` do not; a payment request imposes no constraint.
  One further vector keeps the annotation from standing in for an envelope.

Not covered yet, and deliberately so:

- **Signature, canonicalisation and expiry rules.** The accepted vector proves that a valid signed
  envelope addressed to the receiver is accepted, but the rules that make it valid belong to the
  COB/1 envelope vectors (issue #5), not to the A2A file. Those rules now have their own vectors; the
  fixture here is one `cob.message` signed by a throwaway key whose private half was discarded after
  signing. There is still no tampered-signature or expired vector here, because those would pin COB/1
  rules in the wrong file.
- **`attachCobEnvelope`.** It is the producer-side counterpart of §5 and has no rule of its own; it is
  tested in `packages/core/test/a2a.test.js` instead.
- **Activation outside an HTTP request.** §10.2 is an open question, not a rule.

### `cob1/v1.json`

Covered:

- §2: a well-formed 53-character agent id is accepted, including both `-` and `_`; a bare key, a
  wrong or uppercase prefix, keys shorter or longer than 43 characters, an empty key, padding,
  characters outside the base64url alphabet, whitespace, non-ASCII characters and non-string values
  are refused as `agent`.
- §3: object keys are sorted at every level, by UTF-16 code unit rather than code point (pinned by
  a surrogate-pair key); there is no insignificant whitespace; strings are escaped as `JSON.stringify`
  does, including a lone surrogate, while non-ASCII stays literal; numbers use the ECMAScript form
  and negative zero becomes `0`; scalars, empty containers and array order are preserved; array
  holes become `null`; and a shared, non-cyclic object is allowed. Non-finite numbers, `undefined`,
  functions, symbols, bigints, self-references and mutual cycles are refused.
- §4.3: a signed `cob.message` verifies; a `body` changed after signing is refused as `signature`;
  an unsupported `cob` version is refused as `version`. Each member of §4.3 steps 1–3 is refused for
  its own reason when malformed: a non-object envelope, an empty `id`, an unregistered `type`, a
  malformed `from` or `to`, a non-instant `created`, a non-existent calendar date or a time out of
  range (both refused as `instant` by §5), a short `nonce`, a `nonce` outside the
  base64url alphabet, or a `body` that is not a plain object. `expires` not later than `created` is
  refused, as are a missing `sig`, a `sig.alg` other than `Ed25519`, a `sig.key` that differs from
  `from`, a `sig.value` that is not 64 bytes, and a `sig.value` outside the base64url alphabet. With
  `expectTo` set, the envelope's own `to` is accepted and another valid agent is refused as
  `to-mismatch`.
- §5: the same signed envelope is refused as `expired` once its `expires` has passed, and as
  `future-dated` while its `created` is beyond the skew allowance.
- §8.1: accepted decimal forms, the format refusals (number, exponent, sign, leading dot or zero,
  whitespace, empty, null), the precision refusal, and equality by base-unit value.
- §8.4: one accepted match and one vector for each of the six failure codes. Underpayment and
  overpayment are separate vectors because §8.4 treats an overpayment as a mismatch rather than a
  success.

Not covered yet, and deliberately so:

- **`AMOUNT_MISSING` and `AMOUNT_UNCOMPARABLE`.** The reference implementation reports them, but §8.4
  does not name a failure code for an absent or incomparable amount, so they are not conformance
  claims yet.
- **Reporting every failing check at once.** §8.4 says **SHOULD**, and each vector has one failure.

## Running the reference runners

```bash
node --test packages/core/test/a2a-vectors.test.js
node --test packages/core/test/cob1-vectors.test.js
```

Each runner fails on an unknown operation, an unknown reason label, a duplicate name, or a vector that
does not match the format. Adding a vector does not require touching the runner unless it introduces a
new operation.
