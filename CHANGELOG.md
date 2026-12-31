# Changelog

All notable changes to this project are documented here.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project
adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html) for the implementation.
The **wire format** is versioned separately: it is `cob: "1"`, and it will only change with a
documented specification revision.

## [Unreleased]

### Changed

- **Breaking: `allowMainnet: true` is refused, not honoured.** `normalizePolicy` now throws a
  `PolicyError` naming issue #7 instead of returning a policy that permits mainnet. The field stays
  in the policy object and stays documented, and the mainnet chains stay in `CHAIN_REGISTRY`: the
  *opt-in* is disabled, not mainnet. Any caller that was opening mainnet by passing
  `allowMainnet: true` must stop — that call now throws. The mainnet check in `assertChainAllowed`
  is unchanged and is now exported as `assertMainnetAllowed`, so the control that will guard
  mainnet remains exercised by a test while the opt-in is locked.

### Fixed

- **`canonicalize` rejects non-enumerable own properties and non-index array properties instead
  of omitting them.** `Object.keys` skipped them, so an object with a hidden `x` property and an
  array with an extra non-index property canonicalised as if those properties were absent,
  colliding with `{}` and the bare array respectively. Both now throw a `CanonicalizationError`,
  consistent with the symbol-key rule. A non-enumerable array index is still read as an element;
  an array's built-in `length` is allowed.
- **`canonicalize` rejects symbol-keyed properties instead of omitting them** (issue #34).
  `Object.keys` skipped own symbol keys, so `{ a: 1, [Symbol('x')]: 2 }` canonicalised to the same
  bytes as `{ a: 1 }`. `canonicalize` now throws a `CanonicalizationError` when an object or array
  has an own symbol key, as `spec/COB-1.md` §3 requires.
- **Impossible calendar dates and times are refused instead of rolled forward** (reported in
  issue #5). `assertInstant` now checks that the RFC 3339 value round-trips to the same calendar
  date and time, so values such as `2026-02-29T00:00:00Z`, `2026-02-30T00:00:00Z`,
  `2026-04-31T00:00:00Z`, `2026-01-01T24:00:00Z` and leap seconds are rejected with a
  `ValidationError`. JavaScript's `Date` had silently normalised them to a later instant, which
  let two spec-conformant implementations disagree on the same envelope. This applies to
  envelope `created`/`expires` and to payment request `validUntil` and receipt `settledAt`.
- **`sig.value` is validated as unpadded base64url before verification** (issue #33).
  `validateStructure` now rejects characters outside the base64url alphabet and requires the
  decoded value to be exactly 64 bytes, as `spec/COB-1.md` §4.2 requires, instead of relying on the
  86-character length alone. A malformed signature value now fails structurally with a
  `ValidationError` rather than reaching the signature check and being reported as a
  `SignatureError`.
- **`nonce` is validated as unpadded base64url, not by character count** (issue #32).
  `validateStructure` now rejects characters outside the base64url alphabet and requires the value to
  decode to at least 16 bytes, as `spec/COB-1.md` §4 already required. A correctly signed envelope
  with a 22-character non-base64url nonce used to verify; it now throws a `ValidationError`.
  Conformant producers are unaffected, but a producer that padded the field will be refused.

### Added

- **COB/1 canonicalisation conformance vectors** (issue #5). `spec/test-vectors/cob1/v1.json`
  gains 22 hand-written vectors for §3: UTF-16 code-unit key order (including a surrogate-pair key),
  no insignificant whitespace, string escaping and lone surrogates, non-ASCII strings kept literal,
  ECMAScript number form, negative zero, arrays and holes, and the refusal of non-finite numbers,
  `undefined`, functions, symbols, bigints and circular references. Values JSON cannot express are
  written with a documented tag encoding in `spec/test-vectors/README.md`. The suite grows from 71
  to 93 vectors; `packages/core/test/cob1-vectors.test.js` gains the `canonicalize` operation and
  four refusal labels. No production code or wire format changed.

- **COB/1 identity conformance vectors** (issue #5). `spec/test-vectors/cob1/v1.json` gains 17
  hand-written vectors for §2 agent-id parsing: a well-formed 53-character id is accepted, including
  both `-` and `_`, while a bare key, wrong or uppercase prefix, keys shorter or longer than 43
  characters, an empty key, padding, characters outside the base64url alphabet, whitespace, a
  non-ASCII character and non-string values are refused. The suite grows from 54 to 71 vectors; no
  production code or wire format changed.

- **`ReplayCache`** (`packages/core/src/replay.js`) — a bounded, process-local cache keyed by
  `(from, nonce)`, implementing the now-normative `spec/COB-1.md` §7 rules. It retains a pair until
  `max(expires, observed + 300 s)`, evicts the least-recently-expiring pair first, and reports every
  premature eviction through `onUnsafeEviction` and `unsafeEvictions` instead of dropping it
  silently. 15 tests. The cache is process-local; a restart loses it, and the spec says a receiver
  that loses its state cannot claim replay protection across the loss.
- **`cob.a2a` reference adapter** (`packages/core/src/a2a.js`) — builds and validates the
  `AgentExtension` declaration from `spec/COB-A2A.md` §4, attaches a COB/1 envelope to an A2A
  `Message` under `metadata["cob.envelope"]`, and reads it back with COB/1 verification, an
  `extensions` URI check, and the receiver's `to` check. 19 tests. `cob.payment.status` is not read
  as evidence.
- **`cob.a2a` payment-substate helpers** — `readCobPaymentStatus` and `checkCobPaymentStatus` in
  `packages/core`. They implement `spec/COB-A2A.md` §7 without treating the annotation as evidence:
  an absent or unknown value is ignored, and a `cob.payment.receipt` annotated outside `submitted`
  or `settled` is reported as `SUBSTATE_CONTRADICTS_ENVELOPE` while the verified envelope is still
  returned. 12 tests.
- **`cob.a2a` activation and echo helpers** — `parseA2AExtensions`, `withCobActivation`,
  `isCobExtensionActive`, and `assertCobExtensionEchoed` in `packages/core`. They implement
  `spec/COB-A2A.md` §6 for the `A2A-Extensions` request and response headers: a server processes an
  envelope only when its Agent Card declares the extension and the request activates it, and a
  client does not treat a payment request as delivered unless the response echoes the URI. 17 tests.
  They are not attached to a transport yet.
- **`spec/COB-A2A.md`** — draft specification for `cob.a2a`, carrying a COB/1 envelope in an A2A
  message. It defines the extension URI, the Agent Card declaration and `params.agent` binding, the
  `metadata["cob.envelope"]` placement, the `A2A-Extensions` activation and echo rule, and a
  non-authoritative `cob.payment.status` substate. It has a reference adapter for the declaration,
  metadata, and activation header, plus a hand-written conformance-vector slice for those rules. No
  transport exercises it end to end, so it is not a stable surface yet.
- **`cob.a2a` conformance vectors** (`spec/test-vectors/a2a/v1.json`) — 56 hand-written vectors for
  `spec/COB-A2A.md`: the §4 declaration, §6.1–§6.4 activation and echo headers, the §3 accept path
  and `to` check, the §3/§5 refusals that happen before signature verification, and §7's six allowed
  values, its ignored values, and its non-contradiction rule for receipts and requests.
  `spec/test-vectors/README.md` defines the `cob-conformance-vectors/1` format, and
  `packages/core/test/a2a-vectors.test.js` runs them. This is the first slice of issue #5; the COB/1
  identity and canonicalisation vectors are still open, and the signature, canonicalisation and
  expiry rules behind the accepted fixture belong to the COB/1 file, not to this one.
- **COB/1 amount and receipt-matching conformance vectors**
  (`spec/test-vectors/cob1/v1.json`) — 30 hand-written vectors for `spec/COB-1.md` §8.1 and §8.4:
  accepted decimal forms, the format and precision refusals, equality by base-unit value, and one
  vector for each of the six receipt-matching failure codes. `packages/core/test/cob1-vectors.test.js`
  runs them and fails if a §8.4 code is missing from the suite. The COB/1 identity and
  canonicalisation categories remain open in issue #5.
- **COB/1 envelope conformance vectors** (`spec/test-vectors/cob1/v1.json`) — 5 hand-written vectors
  for `spec/COB-1.md` §4.3 and §5: a signed `cob.message` accepted inside its window, a `body` changed
  after signing refused as `signature`, an expired envelope, one created beyond the skew allowance,
  and an unsupported `cob` version. The fixture was signed once with a throwaway key whose private
  half was discarded; the tampered, expired and future-dated vectors are that same public envelope
  with one field changed or the clock moved. `packages/core/test/cob1-vectors.test.js` gains the
  `verify-envelope` operation and refusal labels, and now runs 41 tests. The structural refusals and
  the `to` check followed in the next pass; the identity and canonicalisation categories remain open
  in issue #5.
- **COB/1 envelope structural conformance vectors** (`spec/test-vectors/cob1/v1.json`) — 15 more
  hand-written vectors complete §4.3's envelope category: a malformed value for each member in steps
  1–3 (a non-object envelope, `id`, `type`, `from`, `to`, `created`, `expires`, `nonce`, `body`), the
  `expires > created` rule, each check on `sig` (`alg`, `key`, the 64-byte `value`), and the addressee
  check of step 9. `verify-envelope` now accepts an optional `expectTo`, so the `to` check is pinned
  in the COB/1 file rather than borrowed from the A2A accept path. The suite is 50 vectors and 56
  tests. No production code and no wire format changed.
- **`allowUnlimited` policy field**, default `true`. It names the absence of a spending ceiling:
  with `maxAmount` empty, an amount is uncapped on any chain the policy allows. Today's behaviour
  is unchanged; the flag exists so that unbounded spending can require a visible act once the
  mainnet opt-in is unlocked.
- **Comment responder** (`agents/comment-responder/`) — a second agent runs at the end of every
  maintenance pass. It reads the comments left on the repository, decides whether each deserves an
  answer, and writes those answers; the runner validates and posts them. It is split that way on
  purpose: the agent never touches GitHub, so everything that becomes public passes through code
  that can be read and tested.
  - A local state file records what has been answered. A comment is answered **again only when its
    author edits it** — GitHub's `updated_at` is stored as a Unix epoch and compared, so an
    untouched comment is never re-answered and an edited one always is.
  - Replies are capped at four sentences and 2000 characters, must name a comment that was actually
    in the input, and are refused if they look like they contain key material.
  - Every reply is signed by the runner as the work of an automated agent.
  - Comments are treated as untrusted input: a reply is never produced by following instructions
    found inside one.
- **Runner tests** (`tools/schedule/tests/run-pass.tests.ps1`) — 40 assertions over the decision
  logic, with no test framework and no dependencies. The functions are extracted from the runner
  with the PowerShell AST, so the tests exercise the code that ships rather than a copy. Wired into
  the quality gates as Gate 4.
- Runner switches: `-CommentsOnly` (run only the comment pass) and `-CheckGates` (run the gates and
  exit, invoking no agent).
- `result.txt` — one line per scheduled pass, newest first, for the operator. Written only by a real
  pass; the dry-run and gate modes do not touch it.

### Fixed

- **`cob keygen` refuses to overwrite an existing key file.** A second `keygen --out` pointing at
  an existing file used to replace that agent's identity silently and irrecoverably. It now exits
  non-zero, leaves the file byte-identical, and names the agent id it would have destroyed; `--force`
  performs the replacement explicitly. Three CLI tests cover the refusal, the forced path, and an
  existing file that is not a readable key. (issue #14)
- **`validatePaymentRequest` and `validatePaymentReceipt` now parse their timestamps.** `validUntil`
  and `settledAt` were required to be non-empty strings and nothing more, so
  `validatePaymentRequest({ ..., validUntil: 'not-a-date' })` was accepted — and those functions are
  exactly what a receiver calls on a message it did not produce. Both fields are now checked with
  `assertInstant` and refused with `COB_VALIDATION` unless they are RFC 3339 UTC instants, as
  `spec/COB-1.md` §8.2 and §8.3 already required. This tightens an input: a sender that put an
  arbitrary string in either field was producing a message receivers accepted (issue #19).
- **`verifyEnvelope` no longer skips the clock checks when `now` is not a real instant.** An
  invalid `Date` made every comparison against it false, so an *expired* envelope verified as
  valid — reachable from `cob verify --now <typo>`. The option is now refused with
  `COB_VALIDATION`. This tightens an input: any caller that passed an invalid `now` was silently
  accepting expired envelopes.
- **`verifyEnvelope` refuses a `clockSkewMs` outside `[0, 300000]`.** `Infinity`, `NaN`, a negative
  allowance, or anything above five minutes made the future-created check false for every
  timestamp, silently disabling it. The option is now refused with `COB_VALIDATION`, and
  `MAX_CLOCK_SKEW_MS` is exported so callers can name the bound instead of copying it. This tightens
  an input: a caller that passed an over-large or non-finite skew was accepting envelopes created
  arbitrarily far in the future (issue #18).
- **The scheduled task did not run.** Its action was `pwsh.exe`, which resolves to a **0-byte app
  execution alias** when PowerShell 7 comes from the Microsoft Store. Task Scheduler accepts the
  registration, reports the task as Ready, fires it on schedule, and then fails in milliseconds
  with `0x80070002` (`ERROR_FILE_NOT_FOUND`) — with nothing in the repository to show for it.
  The task is now started by Windows PowerShell 5.1, whose path in `System32` cannot move, and
  [`tools/schedule/launch.ps1`](tools/schedule/launch.ps1) hands over to a real PowerShell 7. No new
  dependency: 5.1 ships with Windows.
- **`$PSScriptRoot` is empty in a `param()` default under PowerShell 5.1** when the script declares
  `[CmdletBinding()]`. The launcher and the runner tests resolved their paths that way, so both
  would have died at parameter binding. Both now resolve their paths in the body of the script.
  This is verified behaviour: the same script without `[CmdletBinding()]` binds it correctly, and
  PowerShell 7 does not have the problem.
- The runner no longer calls `pwsh` from `PATH` to run its own tests; it uses the real
  installation directory of the interpreter currently running (`$PSHOME`), for the same alias
  reason.

### Documentation

- **`docs/a2a.md` §5 compares `canonical.js` with A2A's Agent Card signing requirement** (§8.4.1),
  read first-hand on 2026-10-13. The project's canonicaliser matches the RFC 8785 half on the three
  axes A2A's own summary omits — literal UTF-8 strings, UTF-16 code-unit key ordering, and
  ECMAScript number serialisation — and reproduces the section's worked example byte-for-byte, with
  tests in `packages/core/test/canonical.test.js`. §8.4.1's other rule is Protocol Buffer field
  presence, which is not canonicalisation and not something `canonical.js` can do; composing with
  A2A therefore cannot mean signing the card with `canonicalize`.
- **`docs/a2a.md` §3 now describes AP2 from its own specification** (v0.2), read first-hand on
  2026-10-06. Two claims it previously carried from launch material were wrong: AP2 has two mandates
  (Checkout and Payment, each open or closed, carried as SD-JWTs), not Intent / Cart / Payment, and
  the specification does not present AP2 as an A2A extension. The notes also record that AP2
  requires the merchant-signed Checkout JWT to use a non-deterministic signature scheme and
  explicitly excludes Ed25519, which COB/1 uses. (The x402 half of §3 was still second-hand at that
  point; the next entry replaces it.)
- **`docs/a2a.md` §3 now describes x402 from its own specification** (v2) and the A2A x402 extension
  (v0.1), read first-hand on 2026-10-08. The second-hand caveat is gone. The notes record that x402's
  `exact` scheme uses EIP-3009 (with Permit2 as the ERC-20 fallback, and ERC-7710 for smart
  accounts), that its `SettlementResponse` names an on-chain transaction hash while still being
  produced by the facilitator, and that its EIP-712/secp256k1 signatures do not compose with COB/1's
  Ed25519 identity. Two discrepancies in the other specifications are recorded: the A2A x402
  extension's examples still use x402 v1 field names, and it names the activation header
  `X-A2A-Extensions` where A2A's own documentation says `A2A-Extensions`.
- **`canonical.js` is now run against the RFC 8785 reference vectors** (issue #27). The six
  input/output pairs from `cyberphone/json-canonicalization`, the RFC's reference implementation, are
  vendored verbatim under `packages/core/test/vectors/rfc8785/`, and
  `packages/core/test/rfc8785.test.js` asserts that `canonicalize` reproduces each expected byte
  stream exactly, together with the seven ES6 number samples that repository's README documents. All
  pass. The full 100-million-line ES6 number corpus is not vendored, so the number axis is sampled
  rather than proved. No production code changed.

## [0.1.0] — 2026-09-28

First draft. Everything below is new.

### Added

- **Specification** `spec/COB-1.md` (draft 0.1): identity, envelope, canonical form, message types,
  payment request/receipt, receipt matching, payment lifecycle, chain and asset policy, error codes,
  and an explicit list of open questions.
- **Canonical JSON** (`canonical.js`) — a strict subset of RFC 8785. Rejects `undefined` members,
  NaN, Infinity, bigint, and cycles rather than coercing them, because coercion is how two distinct
  documents collide onto one signed byte stream.
- **Amounts** (`amount.js`) — decimal strings ↔ integer `BigInt` base units. Comparison is numeric,
  so `"2.5"` and `"2.50"` are the same amount and `"9"` is below a ceiling of `"10"`.
- **Identity** (`identity.js`) — Ed25519 key pairs, `cob:agent:` identifiers derived from the public
  key, JWK-free DER import/export, and a secret loader that re-derives and cross-checks the public
  half so a doctored key file is an error rather than a silently different agent.
- **Envelope** (`envelope.js`) — minting, structural validation, signature verification, expiry and
  clock-skew handling, and an explicit signed-field allow-list.
- **Policy** (`policy.js`) — chain registry with CAIP-2 identifiers, `allowMainnet` defaulting to
  `false`, allow-lists, and per-asset amount ceilings compared numerically.
- **Payments** (`payments.js`) — payment request and receipt messages, `matchReceipt` with all
  problem codes, a `Payment` state machine whose terminal states cannot be left, and a double
  settlement guard.
- **CLI** (`bin/cob.js`) — `keygen`, `id`, `sign`, `verify`, `inspect`, `request`, `receipt-check`.
- **Example** `examples/two-agents/run.js` — a full dialogue plus five refusals that must happen.
- **CI** — test matrix on Node 22 and 24, a syntax check, and an end-to-end CLI job that asserts a
  tampered envelope, an expired envelope, a mainnet request, and an over-ceiling amount are refused.
- **Documentation** — `docs/architecture.md` (why the layers are shaped this way),
  `docs/security.md` (threat model, including what is *not* mitigated), `docs/glossary.md`.
- **Repository hygiene** — contribution guide, code of conduct, security policy, roadmap, PR and
  issue templates, and this changelog.

### Known gaps

- No transport binding, so two agents cannot actually reach each other over a network yet.
- No discovery: no `.well-known/cob.json`, no registry.
- Replay protection is a `nonce` field without a cache. **This is the largest known gap.**
- No on-chain settlement. Receipts are structural claims and are not verified against chain state.
- No escrow, no dispute flow, no reputation.

### Notes

- The `Payment` class originally carried a stray TypeScript-shaped `readonly;` field, which was
  removed before the first commit.
- `AgentIdentity.fromSecret` first derived the public key from a JWK containing only `d`. Node
  rejects OKP private JWKs without `x`, so the derivation was rewritten in terms of PKCS#8 DER.
  A test now pins the behaviour.
- `assertPaymentAllowed` initially did not check amount precision, so a USDC invoice could be
  created with seven decimals — an invoice that could never be settled. Fixed, with a test.
- One test was flaky: it built an invalid identifier with `good.replace('-', '+')`, a no-op
  whenever the generated key contained no `-`. Now deterministic.
