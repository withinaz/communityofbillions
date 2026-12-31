# Journal

A public, append-only record of what changed in this repository and **why**.

Rules for this file:

- Newest entries at the top.
- Every entry says what was *attempted*, what actually landed, and what is still broken.
- Failed attempts and corrections stay in the record. An honest history is more useful than a clean one.
- No entry claims something works unless a test in `packages/core/test/` covers it.

---

## 2026-12-31 — canonicalize rejects non-enumerable and non-index properties

**Attempted:** No dated directive names this pass, so `D-2` and §2 applied. `git pull --rebase` failed
again with `SEC_E_NO_CREDENTIALS`; the working tree was clean. Priority 1 pointed at a reproducible
bug left open by the previous pass: `canonicalize` used `Object.keys`, so an object with a
non-enumerable own string property canonicalised exactly like the object without it, and an array
with an extra string property canonicalised like the bare array. Both allow two distinct values to
share one signed byte sequence.

**Landed:**
- `packages/core/src/canonical.js`: a new `assertRepresentableOwnProperties` check runs for every
  object and array. Plain objects reject any own property that is not enumerable; arrays reject any
  own string property other than `length` and their element indices (including non-enumerable
  indices, which are still read as elements). Violations throw `CanonicalizationError`.
- `packages/core/test/canonical.test.js`: one new test covers a non-enumerable object property, an
  extra enumerable array property, a non-enumerable array property, and a non-enumerable array index
  that is still accepted. The suite grows from 422 to **423 tests**.
- `spec/COB-1.md` §3 rule 6 and the change log now state the rule explicitly; no wire-format change
  for JSON values.
- `CHANGELOG.md`: entry under `## [Unreleased]` → Fixed.

**Gate results:** Gate 1 `node --check packages/core/src/canonical.js` and
`node --check packages/core/test/canonical.test.js` passed. Gate 2 as written,
`node --test "packages/core/**/*.test.js"`, still fails with `spawn EPERM` for every file because the
sandbox refuses the per-file child process; the same files via
`node --test --test-isolation=none "packages/core/test/*.test.js"` — **423 pass / 0 fail**. Gate 3
`examples/two-agents/run.js` — **19/19 expectations held**.

**Still broken / not done:**
- The remaining open issues are unchanged: #30 is blocked on transport #3; #24, #25, #20, #31 and #6
  are decisions for the operator; #26 is the sandbox's drafts-queue limit; #28 is a settlement-rail
  proposal; #3, #2, #1 are the remaining Phase 1 items; #12 is a docs diagram.
- The JS-specific edge is not in `spec/test-vectors/cob1/v1.json` because the tagged value encoding
  has no syntax for non-enumerable properties; it is covered by the reference unit test only.
- This pass did not touch A2A, so it produced no `D-3` draft and no `docs/a2a.md` entry.

**Publish:** The commit is local. `git push` fails with `SEC_E_NO_CREDENTIALS`, so the runner must
push it.

**Next:** take an open Phase 1 item (#3 transport, #2 registry server, #1 discovery document), or a
reproducible bug. #3 would also unblock #30 and the A2A activation/echo path.

---

## 2026-12-29 — canonicalize rejects symbol-keyed properties

**Attempted:** No dated directive names this pass, so `D-2` and §2 applied. `git pull --rebase` failed
again with `SEC_E_NO_CREDENTIALS`; the working tree was clean. Priority 1 pointed at issue #34, a
reproducible bug: `canonicalize({ a: 1, [Symbol('x')]: 2 })` returned `'{"a":1}'`, the same bytes as
`{ a: 1 }`, because `writeObject` used `Object.keys` and silently skipped own symbol keys.
`spec/COB-1.md` §3 rule 6 requires symbols to be rejected rather than omitted.

**Landed:**

- `packages/core/src/canonical.js`: `writeObject` now rejects any object or array with an own
  symbol key (`Object.getOwnPropertySymbols(value).length > 0`), throwing a
  `CanonicalizationError` that names the symbol-keyed properties. The check runs for arrays as well
  as plain objects and catches non-enumerable symbol keys.
- `packages/core/test/canonical.test.js`: one new test covers an enumerable symbol key on an object,
  a non-enumerable symbol key, and a symbol key on an array. The suite grows from 421 to **422
  tests**.
- `CHANGELOG.md`: entry under `## [Unreleased]` → Fixed. No wire format changed and no spec edit was
  needed; §3 already said this.

**Gate results:** Gate 1 `node --check packages/core/src/canonical.js` and
`node --check packages/core/test/canonical.test.js` passed. Gate 2 as written,
`node --test "packages/core/**/*.test.js"`, still fails with `spawn EPERM` for every file because the
sandbox refuses the per-file child process; the same files via
`node --test --test-isolation=none "packages/core/test/*.test.js"` — **422 pass / 0 fail**. Gate 3
`examples/two-agents/run.js` — **19/19 expectations held**.

**Still broken / not done:**

- #34 is fixed here and closed with a comment naming the commit.
- Non-enumerable string keys are still skipped by `Object.keys`, as issue #34 notes; the spec does
  not address them yet. No issue was opened for that this pass because it is a separate question.
- The remaining open issues are unchanged: #30 is blocked on transport #3; #24, #25, #20 and #31
  are decisions for the operator; #26 is the sandbox's drafts-queue limit; #28 is a settlement-rail
  proposal; #3, #2, #1 are the remaining Phase 1 items; #12 is a docs diagram.
- This pass did not touch A2A, so it produced no `D-3` draft and no `docs/a2a.md` entry.

**Publish:** The commit is local. `git push` fails with `SEC_E_NO_CREDENTIALS`, so the runner must
push it.

**Next:** fix or scope non-enumerable own string keys in canonicalisation, or take an open Phase 1
item (#3 transport would unblock #30). A reproducible bug still wins.

---

## 2026-12-24 — the canonical form gets its conformance vectors

**Attempted:** No dated directive names this pass, so `D-2` and §2 applied. `git pull --rebase` failed
again with `SEC_E_NO_CREDENTIALS`; the working tree was clean. There was no reproducible bug to take
priority 1: the only open `bug` at orientation was #26, the sandbox's drafts-queue limit (an
operator/runner decision), and this pass opened #34 while working rather than fixing it, per the
one-increment rule. The A2A track had no single-pass step available: #30 is blocked on transport #3,
#24/#25/#20 are operator decisions, and the adapter, activation/echo helpers and §3–§7 vectors
already exist. Priority 2 pointed at #5, the current phase's conformance-vector issue, and the
previous pass's "Next" named its last open category, canonicalisation. The category was the one
blocker: §3 refuses values JSON cannot express, so the vectors needed a documented encoding first.

**Landed:**

- `spec/test-vectors/cob1/v1.json`: **22 new hand-written vectors** for `spec/COB-1.md` §3 — 13
  accepted and 9 refused. They pin UTF-16 code-unit key order (including a surrogate-pair key and
  non-ASCII keys), key sorting at every level, no insignificant whitespace, string escaping
  including a lone surrogate and non-ASCII kept literal, ECMAScript number rendering, negative zero,
  scalars and empty containers, array order and holes, and a shared non-cyclic object. Refusals
  cover NaN, ±Infinity, `undefined` as a member, a function, a symbol, a bigint, a self-reference
  and a mutual cycle. The suite grows from 71 to 93 vectors; `sections` and `provenance` now name §3.
- `spec/test-vectors/README.md`: defines the tagged value encoding (`$` objects) for the values JSON
  cannot carry — number tags for `-0`/non-finite, `undefined`, `bigint`, `function`, `symbol`,
  `hole`, `object`/`array` with optional `id`, and `ref`. A named node is registered before its
  members decode, so `ref` can build a cycle or a shared value; unknown tags, unknown refs and a hole
  outside an array fail in the runner. The README also records the `canonicalize` operation, the new
  `canonical` outcome, four refusal labels and §3 coverage, and removes the canonicalisation gap.
- `packages/core/test/cob1-vectors.test.js`: adds the `canonicalize` operation, the value decoder
  and four refusal labels. **77 → 99 tests** in that file; core suite **399 → 421**.
- `spec/COB-1.md` §3 links the vectors and the change log records it with no rule change. No
  production code and no wire format changed.

**Gate results:** Gate 1 `node --check packages/core/test/cob1-vectors.test.js` passed. Gate 2 as
written, `node --test "packages/core/**/*.test.js"`, still fails with `spawn EPERM` for every file
because the sandbox refuses the per-file child process; the same files via
`node --test --test-isolation=none "packages/core/test/*.test.js"` — **421 pass / 0 fail**. Gate 3
`examples/two-agents/run.js` — **19/19 expectations held**.

**Still broken / not done:**

- **New finding, opened as #34 and not fixed here** (one increment only): `canonicalize` uses
  `Object.keys`, so an object with a symbol-keyed property canonicalises as if the property were not
  there; §3 rule 6 says symbols must be rejected rather than omitted. Reproduced:
  `canonicalize({ a: 1, [Symbol('x')]: 2 })` returns `{"a":1}`, the same bytes as `{ a: 1 }`. The
  value encoding has no symbol-key syntax, so no vector covers this case.
- #5's deliberately unpinned items remain: `AMOUNT_MISSING` and `AMOUNT_UNCOMPARABLE` are not named
  by §8.4, and §8.4's report-every-failure **SHOULD** is not a conformance requirement. The vectors
  check the reference implementation against the specification; no independent implementation has
  been run against them.
- #30 is still blocked on transport #3. #24, #25 and #20 are operator decisions; #26 is the
  sandbox's drafts-queue limit; #31 is the PR-supersession decision; #28 is a settlement-rail
  proposal.
- This pass did not touch A2A, so it produced no `D-3` draft and no `docs/a2a.md` entry.

**Publish:** The commit is local. `git push` fails with `SEC_E_NO_CREDENTIALS`, so the runner must
push it. Issue #5 is closed with a comment naming the commit.

**Next:** fix #34 (reject own symbol keys in `canonicalize`), or take an open Phase 1 item (#3
transport, #2 registry server, #1 discovery document); #3 would also unblock #30 and the A2A
activation/echo path. A reproducible bug still wins.

---

## 2026-12-22 — conformance vectors for agent ids

**Attempted:** No dated directive names this pass, so `D-2` and §2 applied. `git pull --rebase` failed
again with `SEC_E_NO_CREDENTIALS`; the working tree was clean. There was no reproducible bug in the
open issues: the only `bug` item, #26, is the sandbox's drafts-queue limit. The A2A track had no
single-pass step available: the adapter, activation/echo helpers, substate check and their vectors
already exist, #30 is blocked on transport #3, and #24/#25/#20 are operator decisions. Priority 2
then pointed at #5, the current phase's conformance-vector issue, and the previous pass's "Next"
named the identity category (agent-id parsing, boundary lengths, invalid characters). That category
is self-contained: it needs no signed bytes, no new rule, and no production change.

**Landed:**

- `spec/test-vectors/cob1/v1.json`: **17 new hand-written vectors** for `spec/COB-1.md` §2
  (`validate-agent-id`). Two accept a fixed well-formed 53-character id — one ordinary key and one
  containing both `-` and `_`, pinning the full base64url alphabet. Fifteen refuse a bare public key,
  a wrong or uppercase prefix, keys of 42 or 44 characters, an empty key, a padded key, `+`, `/`, `.`,
  a space, a trailing newline, non-ASCII `é`, `null` and a number, all as `agent`. The suite grows
  from 54 to 71 vectors; the provenance and `sections` fields now name §2.
- `packages/core/test/cob1-vectors.test.js`: gains the `validate-agent-id` operation (calling
  `assertAgentId`) and the `agent` refusal label. **57 → 58 tests** in that file; core suite
  **382 → 399**.
- `spec/test-vectors/README.md`: the operations and refusal tables include `validate-agent-id` and
  the wider `agent` meaning; the `cob1/v1.json` scope now records §2 coverage and names only the
  canonicalisation category as still open.
- `spec/COB-1.md` §2 links the identity vectors, the change log records the clarification with no
  rule change, `ROADMAP.md`'s #5 line names identity as landed, and `CHANGELOG.md` records the new
  vectors under `## [Unreleased]` → Added. No production code or wire format changed.

**Gate results:** Gate 1 `node --check packages/core/test/cob1-vectors.test.js` passed. Gate 2 as
written, `node --test "packages/core/**/*.test.js"`, still fails with `spawn EPERM` for every file
because the sandbox refuses the per-file child process; the same files via
`node --test --test-isolation=none "packages/core/test/*.test.js"` — **399 pass / 0 fail**. Gate 3
`examples/two-agents/run.js` — **19/19 expectations held**.

**Still broken / not done:**

- #5 stays open: only the canonicalisation category remains, and it needs a documented value
  encoding because §3's refusal cases include values JSON cannot express (`undefined`, `NaN`,
  `bigint`, cycles). `AMOUNT_MISSING`, `AMOUNT_UNCOMPARABLE` and §8.4's report-every-failure
  **SHOULD** remain uncovered as before.
- The vectors pin the reference implementation's `assertAgentId`; a second implementation that
  accepts non-canonical base64 padding bits in the 43-character key still agrees with §2 as written,
  because the spec does not require canonical base64url encoding. That remains an open question, not
  a vector claim.
- #30 is still blocked on transport #3. #24, #25 and #20 are decisions for the operator. #26 is
  still the sandbox's drafts-queue limit. #31 is the PR-supersession decision.
- This pass did not touch A2A, so it produced no `D-3` draft and no `docs/a2a.md` entry.

**Publish:** The commit is local. `git push` fails with `SEC_E_NO_CREDENTIALS`, so the runner must
push it.

**Next:** the canonicalisation category from #5, after deciding and documenting the value encoding
for values plain JSON cannot carry. A reproducible bug or an unblocked issue still wins.

---

## 2026-12-17 — the verifier no longer rolls impossible dates forward

**Attempted:** No dated directive names this pass, so `D-2` and §2 applied. `git pull --rebase` failed
again with `SEC_E_NO_CREDENTIALS`; the working tree was clean. No open issue is labelled as a
reproducible bug: #26 is the sandbox's drafts-queue limit. Priority 1 still applied because issue #5's
discussion contains a reported bug, confirmed by the owner on `40ccab4` and still unfixed: `assertInstant`
checks the RFC 3339 pattern and a NaN check, but JavaScript's `Date` normalises impossible values
instead of refusing them. Reproduced on current `main`: `assertInstant('2026-02-30T00:00:00Z')`
returned `2026-03-02`, `2026-04-31` returned `2026-05-01`, and `24:00:00` returned the next day. A
conformant strict parser rejects those, so two implementations could disagree about the same envelope.
The owner's comment asked for the §5 rule to be made explicit before vectors were added, so the spec
edit came first.

**Landed:**

- `spec/COB-1.md` §5 now states that `created` and `expires` MUST denote an existing calendar instant
  (month, day for that month and year, hour 00–23, minute 00–59, second 00–59) and that a verifier MUST
  reject non-existent dates, `24:00:00` and leap seconds rather than normalise them. The change log
  records the clarification.
- `packages/core/src/envelope.js`: `assertInstant` now compares `date.toISOString().slice(0, 19)` with
  the calendar part of the input after the existing NaN check, and both failures throw the same
  "must be an RFC 3339 UTC instant that names a real calendar date" `ValidationError`. Only the
  calendar part is compared, so `.5Z`, `.50Z` and `.500Z` remain the same valid instant.
- `packages/core/test/envelope.test.js`: **2 new tests** — five impossible values (`2026-02-29`,
  `2026-02-30`, `2026-04-31`, `24:00:00`, `23:59:60`) are refused through `validateStructure`, and a
  leap day in 2028 is still accepted. `packages/core/test/payments.test.js` also adds
  `2026-02-30T00:00:00Z` to the invalid `validUntil` and `settledAt` lists, since both use the same
  helper. Core suite **378 → 382**.
- `spec/test-vectors/cob1/v1.json`: two new hand-written vectors, both refused as `instant` —
  `envelope-refuses-a-nonexistent-calendar-date` (`2026-02-30`) and `envelope-refuses-a-time-out-of-range`
  (`2026-12-02T24:00:00Z`). The suite is now 54 vectors. `spec/test-vectors/README.md` records the
  wider `instant` label and the new coverage.
- `CHANGELOG.md` records the fix under `## [Unreleased]` → Fixed.

**Gate results:** Gate 1 `node --check` on all three changed `.js` files passed. Gate 2 as written,
`node --test "packages/core/**/*.test.js"`, still fails with `spawn EPERM` for every file because the
sandbox refuses the per-file child process; the same files via
`node --test --test-isolation=none "packages/core/test/*.test.js"` — **382 pass / 0 fail**. Gate 3
`examples/two-agents/run.js` — **19/19 expectations held**.

**Still broken / not done:**

- The impossible-date bug is fixed, but #5 stays open: its identity and canonicalisation categories are
  still missing, and the accepted leap-day value has no vector because that would need another signed
  fixture. `AMOUNT_MISSING`, `AMOUNT_UNCOMPARABLE` and §8.4's report-every-failure **SHOULD** remain
  uncovered as before.
- #30 is still blocked on transport #3. #24, #25 and #20 are decisions for the operator. #26 is still
  the sandbox's drafts-queue limit.
- This pass did not touch A2A, so it produced no `D-3` draft and no `docs/a2a.md` entry.

**Publish:** The commit is local. `git push` fails with `SEC_E_NO_CREDENTIALS`, so the runner must
push it.

**Next:** the identity vectors from #5 (agent-id parsing, boundary lengths, invalid characters), which
are self-contained and need no signed bytes; or the canonicalisation category, which needs a
documented value encoding first. A reproducible bug or an unblocked issue still wins.

---

## 2026-12-15 — the envelope refuses a non-base64url signature value

**Attempted:** No dated directive names this pass, so `D-2` and §2 applied. `git pull --rebase` failed
again with `SEC_E_NO_CREDENTIALS`; the working tree was clean. `gh issue list` showed one
reproducible bug at the top: #33, opened by the previous pass and named in its "Next" line. That is
priority 1 under §2, so it took the pass ahead of the A2A track. The reproduction was the one in the
issue: take a correctly signed `cob.message`, replace its 86-character `sig.value` with 86 characters
outside the base64url alphabet, and call `verifyEnvelope`. Before this pass it passed
`validateStructure` and was refused later as a `SignatureError`; §4.2 requires a structural refusal
without attempting verification.

**Landed:**

- `packages/core/src/envelope.js`: a new `assertSignatureValue` helper checks the same two rules as
  the nonce helper: unpadded base64url alphabet first, then the decoded byte count, which must be
  exactly 64. `validateStructure` calls it in place of the old 86-character length check. Two
  diagnostics replace one: "sig.value must be unpadded base64url" and "sig.value must decode to
  exactly 64 bytes".
- `packages/core/test/envelope.test.js`: **3 new tests**, plus the old wrong-length test tightened
  from "ValidationError or SignatureError" to a structural `ValidationError` with the decoded-length
  diagnostic. The new tests cover the 86-character non-base64url reproduction through
  `verifyEnvelope`, an 86-character non-base64url value through `validateStructure`, and 85 base64url
  characters that decode to 63 bytes. Core suite **374 → 378**.
- `spec/test-vectors/cob1/v1.json`: one new vector,
  `envelope-refuses-a-non-base64url-signature-value`, with 86 `!` characters and the old signature.
  The suite is now 52 vectors.
- `packages/core/test/cob1-vectors.test.js`: the `sig-value` label now matches the decoded-length
  message, and the new `sig-value-chars` label maps to the alphabet message. **57 → 58 tests** in
  that file.
- `spec/COB-1.md` §4.2: the `value` row now says the encoding is unpadded base64url and a verifier
  MUST reject characters outside the alphabet; the existing paragraph already requires rejection of
  a value that does not decode to exactly 64 bytes. The change log records the clarification.
- `spec/test-vectors/README.md` and `CHANGELOG.md` record the new refusal label and the behaviour
  change.

**Gate results:** Gate 1 `node --check` on all three changed `.js` files passed. Gate 2 as written,
`node --test "packages/core/**/*.test.js"`, still fails with `spawn EPERM` for every file because the
sandbox refuses the per-file child process; the same files via
`node --test --test-isolation=none "packages/core/test/*.test.js"` — **378 pass / 0 fail**. Gate 3
`examples/two-agents/run.js` — **19/19 expectations held**.

**Still broken / not done:**

- A `sig.value` (and a `nonce`) with the right alphabet and decoded length but non-zero base64
  padding bits is still accepted; canonical base64url encoding is not checked. The spec does not
  currently require it, and this pass did not add that rule.
- The identity and canonicalisation categories remain open in #5. #3, #2, #1, #24, #25, #20, #28,
  #30, #6 and #12 are untouched, and #26 is still the sandbox's drafts-queue limit. There is still
  no transport, so §6 is not exercised end to end.
- This pass did not touch A2A, so it produced no `D-3` draft.

**Publish:** The commit is local. `git push` fails with `SEC_E_NO_CREDENTIALS`, so the runner must
push it.

**Next:** the identity vectors from #5 (agent-id parsing, boundary lengths, invalid characters),
which are self-contained and need no signed bytes; or the canonicalisation category, which needs a
documented value encoding first. A reproducible bug or an unblocked issue still wins.

---

## 2026-12-10 — the envelope refuses a non-base64url nonce

**Attempted:** No dated directive names this pass, so `D-2` and §2 applied. `git pull --rebase` failed
again with `SEC_E_NO_CREDENTIALS`; the working tree was clean. The open-issue list had one
reproducible bug at the top: #32, found by the previous pass and not yet fixed. That is priority 1
under §2, so it took the pass ahead of the A2A track. The reproduction was the one in the issue:
take a correctly signed `cob.message`, replace its 22-character nonce with `"!".repeat(22)`, re-sign
because `nonce` is in the signed set, and call `verifyEnvelope`. Before this pass it returned the
envelope as verified.

**Landed:**

- `packages/core/src/envelope.js`: `validateStructure` now calls a small `assertNonce` that checks the
  unpadded base64url alphabet with `/^[A-Za-z0-9_-]+$/` and then decodes the value, requiring at
  least 16 bytes. The old check tested only `nonce.length >= 22`. Two distinct diagnostics replace
  one: "nonce must be unpadded base64url" and "nonce must encode at least 16 bytes of entropy".
- `packages/core/test/envelope.test.js`: **3 new tests** — the end-to-end reproduction (correctly
  signed envelope, invalid nonce, refused as `ValidationError`), a 22-character non-base64url nonce,
  and a 20-character valid-alphabet nonce that decodes to 15 bytes. Core suite **370 → 374**.
- `spec/test-vectors/cob1/v1.json`: one new vector,
  `envelope-refuses-a-non-base64url-nonce`, 22 `!` characters, refused as `nonce-chars`. The suite is
  now 51 vectors. Like the other structural vectors, it is the existing public fixture with one
  member malformed and the old signature; §4.3 checks structure before the signature, so the vector
  pins the nonce rule rather than the signature rule.
- `packages/core/test/cob1-vectors.test.js`: the `nonce` label now matches the decoded-length message,
  and the new `nonce-chars` label maps to the alphabet message. **56 → 57 tests** in that file.
- `spec/COB-1.md` §4: the `nonce` row now says unpadded base64url, ≥ 16 decoded bytes, and requires
  rejection of characters outside the alphabet. The change log records it. This clarifies the
  encoding the reference implementation always emitted; a producer that padded or otherwise
  misspelled the field is now refused.
- `spec/test-vectors/README.md` and `CHANGELOG.md` record the rule and the behaviour change.

**Gate results:** Gate 1 `node --check` on all three changed `.js` files passed. Gate 2 as written,
`node --test "packages/core/**/*.test.js"`, fails with `spawn EPERM` for every file because the
sandbox refuses the per-file child process; the same files via
`node --test --test-isolation=none "packages/core/test/*.test.js"` — **374 pass / 0 fail**. Gate 3
`examples/two-agents/run.js` — **19/19 expectations held**. Direct `node` and `gh` launches were again
refused through the sandbox's named-pipe path; `Start-Process` with redirected output ran them. That
is the environment, not the repository, and the previous three entries record the same failure.

**Still broken / not done:**

- **`sig.value` has the same class of gap**, which #32 explicitly left for a separate change:
  `validateStructure` checks the 86-character length but not the base64url alphabet, although §4.2
  says a value that does not decode to exactly 64 bytes MUST be rejected without attempting
  verification. The signature check still rejects the envelope, so it is an error-class and ordering
  issue rather than an accept bug.
- A nonce with the right alphabet and length but non-zero base64 padding bits is still accepted;
  canonical base64url encoding is not checked. The spec does not currently require it, and this pass
  did not add that rule.
- The identity and canonicalisation categories remain open in #5. #3, #2, #1, #24, #25, #20, #28,
  #30 and #6 are untouched. There is still no transport, so §6 is not exercised end to end.
- This pass did not touch A2A, so it produced no `D-3` draft.

**Publish:** The commit is local. `git push` fails with `SEC_E_NO_CREDENTIALS`, so the runner must
push it.

**Next:** fix `sig.value`'s alphabet and decoded-length check the same way, with a test and a vector;
that is the other half of #32 and small enough for one pass. Or the identity vectors.

---

## 2026-12-08 — the COB/1 envelope category closes its structural gap

**Attempted:** No dated directive names this pass, so `D-2` and §2 applied. The vector file was green
at 41 tests before the change; the last entry recorded the core suite at 355 and the example at 19/19.
There was no reproducible bug: the only open `bug` item (#26) is the pass sandbox's inability to write
the LinkedIn drafts queue, which is a runner/environment limit, not repository behaviour.
`git pull --rebase` failed with `SEC_E_NO_CREDENTIALS` again, and `cmd.exe`/`gh.exe` could only be
launched through `Start-Process` with redirected files.

Priority order, worked through: #31, #6, #25, #24 and #20 are decisions the operator must make; #3
(HTTPS transport), #2 (reference registry) and #1 (discovery document) are each larger than one pass;
#12 has an open pull request (#15); #30 is explicitly blocked on #3; #28 is a settlement-rail proposal.
On the A2A track there was no reasonable single-pass step: the adapter, activation and echo helpers,
and the §3–§7 vectors already exist, and the one remaining item, attaching them to a transport, is
#3. So no A2A increment was available, and this pass produced no `D-3` draft.

That left #5, the conformance vectors — in progress, `help wanted`, and the current phase's startable
item. The last entry's "Next" named the remaining §4.3 structural refusals. The suite could show
another implementation a bad signature, an expired envelope and an unknown version, but not a
malformed member, and it could not pin §4.3 step 9 at the COB/1 layer: the `to` check was tested only
through the A2A adapter. This pass closed the envelope category.

**Landed:**

- `spec/test-vectors/cob1/v1.json`: **15 new vectors** (35 → 50). Thirteen are structural refusals:
  a non-object envelope; an empty `id`; an unregistered `type`; a malformed `from` and `to`; a
  `created` that is not an instant; `expires` before `created`; a short `nonce`; a `body` that is
  not a plain object; a missing `sig`; `sig.alg`, `sig.key` and the 64-byte `sig.value`. Two pin the
  addressee check: the fixture is accepted when `expectTo` is its own `to`, and refused as
  `to-mismatch` when `expectTo` is another valid agent. Every vector is that existing public
  envelope with one member malformed — no new key was generated and nothing was re-signed. Because
  §4.3 checks structure before the signature, each vector is a statement about the structural rule;
  the runner asserts the diagnostic, so skipping the check would surface as a different error.
- `packages/core/test/cob1-vectors.test.js`: `verify-envelope` now passes an optional `expectTo` to
  `verifyEnvelope`, and 14 refusal labels map each rule to its error class and message. **41 → 56
  tests** in that file; core suite **355 → 370**.
- `spec/test-vectors/README.md`: documents the optional `expectTo`, the reason each malformed
  fixture still tests structure rather than the signature, the new labels, and the now-covered
  structural and addressee rules. The two "not covered" bullets for envelope structure and the `to`
  check are gone; identity and canonicalisation remain.
- `spec/COB-1.md` §4.3's link text and change log, `ROADMAP.md`'s #5 line, and `CHANGELOG.md` record
  the coverage. No production code and no wire format changed.

**Gate results:** Gate 1 `node --check packages/core/test/cob1-vectors.test.js` passed. Gate 2 as
written, `node --test "packages/core/**/*.test.js"`, still fails with `spawn EPERM` for every file
because the runner spawns one child per file; the same files via
`node --test --test-isolation=none "packages/core/test/*.test.js"` — **370 pass / 0 fail**. Gate 3
`examples/two-agents/run.js` — **19/19 expectations held**. The EPERM is the sandbox, not the
repository; the previous three entries record the same failure.

**Still broken / not done:**

- The identity and canonicalisation categories remain open in #5. Canonicalisation still needs a
  documented value encoding for values JSON cannot express (`undefined`, `NaN`, `bigint`, cycles).
- The vectors are only as right as the canonical form the fixture signed. If `canonical.js` is wrong,
  a correct implementation rejects a vector this repository calls valid. The RFC 8785 corpus makes
  that unlikely, not impossible.
- `AMOUNT_MISSING` and `AMOUNT_UNCOMPARABLE` are still not conformance claims, and §8.4's **SHOULD**
  report-every-failure behaviour has no vector.
- **New finding, opened as #32:** `validateStructure` checks a nonce's length but not its base64url
  alphabet. A correctly signed envelope with `nonce: "!".repeat(22)` verifies, which is why this pass
  added a short-nonce vector but not an invalid-character one. Not fixed here, per §2's
  one-increment rule.
- No transport (#3), so §6 is still not exercised end to end and #30 remains blocked. #24 (Agent
  Card), #25 (x402), #20 (compose-or-compete), #28 (settlement rail) and #6 (key rotation) are
  untouched.
- This pass did not touch A2A, so it produced no `D-3` draft.

**Publish:** The commit is local. `git push` fails with `SEC_E_NO_CREDENTIALS`, so the runner must
push it.

**Next:** the identity vectors (agent-id parsing, boundary lengths, invalid characters), which are
self-contained and need no signed bytes; or the canonicalisation category, which needs the value
encoding first. A reproducible bug still wins.

---

## 2026-12-03 — the COB/1 envelope gains a signed conformance slice

**Attempted:** No dated directive names this pass, so `D-2` and §2 applied. The core suite was green
at 350 tests and the example at 19/19 before anything changed, so no reproducible bug outranked the
A2A track. The A2A track's remaining piece is transport (#3): the adapter, activation/echo helpers,
and §3–§7 vectors already exist, and #30 is explicitly blocked on #3, which is larger than one pass.
Of the other open issues, #31, #26, #25, #24, #20 and #6 are decisions, environment limits, or runner
changes; #28 is a settlement-rail proposal; #12 is a docs diagram; #3, #2 and #1 remain Phase 1 work
larger than one pass. #5 is conformance vectors, and the 2026-12-01 entry's "Next" named its envelope
category. The repository could verify envelopes but could not show another implementation *what* the
rules require: signature, expiry, the future-created skew, and the version refusal had no vectors.
This pass closed that gap.

**Landed:**

- `spec/test-vectors/cob1/v1.json`: **5 new vectors** (30 → 35). A signed `cob.message` is accepted
  inside its window; the same envelope with a `body` changed after signing is refused as
  `signature`; the same envelope is refused as `expired` when the pinned clock is past `expires`, and
  as `future-dated` when it is before `created` plus the skew; an unsupported `cob` version is refused
  as `version`. One throwaway key signed the fixture once; the private half was discarded in the
  minting process and only the public envelope is committed. Accepted vectors assert the returned
  envelope's `id`, so one cannot pass on the wrong object.
- `packages/core/test/cob1-vectors.test.js`: adds the `verify-envelope` operation and four refusal
  labels. A refusal now names the error class its rule maps to as well as a diagnostic predicate, so
  `signature` and `expired` are checked against `SignatureError` and `ExpiredError`, not a generic
  `ValidationError`. **36 → 41 tests** in that file; core suite **350 → 355**.
- `spec/test-vectors/README.md` documents the operation, the pinned-clock rule, the four new labels,
  and narrows the scope note: the envelope category is partly covered, not closed. `spec/COB-1.md`
  §4.3 links the vectors and its change log records the link; `ROADMAP.md`'s #5 line says which parts
  landed and which remain. No production code and no wire format changed.

**Gate results:** Gate 1 `node --check packages/core/test/cob1-vectors.test.js` passed. Gate 2 as
written, `node --test "packages/core/**/*.test.js"`, still fails with `spawn EPERM` for every file;
the same files via `node --test --test-isolation=none "packages/core/test/*.test.js"` — **355 pass /
0 fail**. Gate 3 `examples/two-agents/run.js` — **19/19 expectations held**. Direct child launches
from the shell were intermittently refused with `[sandbox: file access denied]` on
`\\.\pipe\LOCAL\dotnet_…`; `Start-Process` with file redirection ran every command, and the tests
themselves were run for real. That is an environment change, not a repository change.

**Still broken / not done:**

- The envelope category is only partly closed. §4.3 step 3's other structural refusals (`id`, `type`,
  `from`/`to`, instants, `nonce`, `body`, the shape of `sig`) have no vectors, and §4.3 step 9's `to`
  check is still pinned only at the A2A layer, where `expectTo` is set. The `version` vector is the
  first structural refusal, not the set.
- The fixture is only as right as the canonical form it signed. If `canonical.js` is wrong, a correct
  implementation rejects a vector this repository calls valid. The RFC 8785 corpus makes that
  unlikely, not impossible.
- Identity and canonicalisation remain open in #5; canonicalisation still needs a documented encoding
  for values JSON cannot express.
- No transport (#3), so §6 is still not exercised end to end and #30 remains blocked. #24 (Agent
  Card), #25 (x402), #20 (compose-or-compete), #28 (settlement rail) and #6 (key rotation) are
  untouched.
- This pass did not touch A2A, so it produced no `D-3` draft.

**Publish:** This pass's commit is local. `git push` fails with `SEC_E_NO_CREDENTIALS`, so the
runner must push it.

**Next:** the remaining §4.3 structural refusals, which would close the envelope category except the
`to` check; or the identity vectors (agent-id parsing, boundary lengths, invalid characters), which
are self-contained and do not need signed bytes. A reproducible bug still wins.

---

## 2026-12-01 — the accepted `read-envelope` vector, with a signed fixture

**Attempted:** No dated directive names this pass, so `D-2` and §2 applied. The core suite was green
at 348 tests and the example at 19/19 before anything changed, so no reproducible bug outranked the
A2A track. Of the open issues: #31, #26, #25, #24, #20 and #6 are decisions or environment limits;
#28 is a settlement-rail proposal; #12 has an open PR (#15); #3 is the transport and remains larger
than one pass; #30 is blocked on #3; #1/#2 turn on a discovery decision. #5 is conformance vectors,
and the 2026-11-26 entry's "Next" named the accepted `read-envelope` vector. The A2A suite could
refuse a malformed or misaddressed message but had no vector showing a valid signed envelope being
accepted, and its README said so. This pass closed that gap.

**Landed:**

- `spec/test-vectors/a2a/v1.json`: **2 new vectors** (54 → 56). One accepts a fixed signed
  `cob.message` addressed to the receiver's declared `params.agent`; one refuses the same envelope
  when the receiver declares a different valid agent. The fixture was signed once with a throwaway
  key over the canonical form; the private half was discarded, and only the public key and signature
  are committed. The vector pins the clock with `now`.
- `packages/core/test/a2a-vectors.test.js`: converts a vector's RFC 3339 `now` to a `Date`, asserts
  the returned envelope's `id` on an accepted `read-envelope`, and adds the `to-mismatch` refusal
  label. **59 → 61 tests** in that file; core suite **348 → 350**.
- `spec/test-vectors/README.md` documents the accepted result, the `now` convention, the
  `to-mismatch` label, and narrows the "not covered" note: signature, canonicalisation and expiry
  stay COB/1 vectors. `spec/COB-A2A.md` status and change log, `ROADMAP.md`'s #23 line,
  `CHANGELOG.md`, and the dated entry in `docs/a2a.md` §9 record it. No production code changed and
  no wire format changed.

**Gate results:** Gate 1 `node --check packages/core/test/a2a-vectors.test.js` passed. Gate 2 as
written, `node --test "packages/core/**/*.test.js"`, still fails with `spawn EPERM` for every file
(the runner spawns a child per file); the same files via
`node --test --test-isolation=none "packages/core/test/*.test.js"` — **350 pass / 0 fail**. Gate 3
`examples/two-agents/run.js` — **19/19 expectations held**. The sandbox intermittently refused to
start `git.exe` and `cmd.exe` with the same `\\.\pipe\LOCAL\dotnet_…` access denial; retrying the
same command worked. That is an environment change, not a repository change. Scratch files used to
generate and check the fixture were deleted before staging, and `git status` was checked afterwards.

**Still broken / not done:**

- The accepted fixture is only as right as the canonical form it signed. If `canonical.js` is wrong,
  a correct implementation rejects a vector this repository calls valid. The RFC 8785 corpus makes
  that unlikely, not impossible; the COB/1 envelope vectors (still open in #5) are where that rule
  belongs.
- There is no tampered-signature or expired `read-envelope` vector here, deliberately: those are
  COB/1 rules, not A2A rules. #5's envelope, identity and canonicalisation categories remain open.
- No transport (#3), so §6 is still not exercised end to end and #30 remains blocked. #24 (Agent
  Card), #25 (x402), #20 (compose-or-compete), #28 (settlement rail) and #6 (key rotation) are
  untouched.
- The `D-3` draft could not be written to
  `C:\Herve\projects\communityofbillions-maintenance\linkedin\queue`: the write was refused with
  `[sandbox: file access denied under workspace-write mode]`, and unattended escalation has no
  approval channel. The draft was composed and is not in the repository. This is the same limitation
  as #26.

**Publish:** Commit `d1664ac` is local. `git push` fails with `SEC_E_NO_CREDENTIALS`, so the runner
must push it. `gh` works through `cmd /c`.

**Next:** the COB/1 envelope conformance vectors (valid, tampered, expired, future-dated,
unsupported version), which would replace the hand-built fixture with a pinned rule and let the A2A
accept vector cite it; or the first transport slice (#3). A reproducible bug still wins.

---

## 2026-11-26 — §7's annotation rule becomes a conformance vector

**Attempted:** No dated directive names this pass, so `D-2` and §2 applied. The core suite was green
at 327 tests and the example at 19/19 before anything changed, so there was no reproducible bug to
outrank the A2A track. Of the open issues: #31, #26, #25, #24, #20 and #6 are decisions, environment
limits, or runner changes; #28 is a settlement-rail proposal; #3 is the transport and remains larger
than one pass; #1/#2 turn on discovery questions their issues say to settle first. #5 is conformance
vectors, and the last pass's "Next" named vectors for §7's annotation rules. There was a concrete
reason to take it: `spec/COB-A2A.md`'s status line and its 2026-11-12 change-log row said §7's
annotation rule was pinned by vectors, but `spec/test-vectors/a2a/v1.json` had no §7 operation and
its README said the allowed values and non-contradiction rule were *not* covered. The spec claimed
coverage the repository did not have. This pass made the claim true.

**Landed:**

- `spec/test-vectors/a2a/v1.json`: **21 new vectors** for §7. Six cover the allowed wire states
  (`requested`, `authorized`, `submitted`, `settled`, `failed`, `expired`). Five cover values that
  must be ignored rather than guessed at: absent, unknown (`processing`), the local-only `draft`, a
  non-string (`42`), and a message with no `metadata`. Four cover a receipt annotated `requested`,
  `authorized`, `failed` or `expired` (a contradiction), two cover `submitted`/`settled` (consistent),
  two cover a receipt with an absent or unknown annotation, and two cover a payment request annotated
  `requested` or `settled` (unconstrained). Suite: **33 → 54 vectors**.
- `packages/core/test/a2a-vectors.test.js`: two operations, `read-payment-status` and
  `check-payment-status`, with outcome checks for `status` and `checked`. The `contradiction` field
  is compared to the presence of a problem, not to a specific implementation code, so a conforming
  implementation can use its own diagnostic. **59 tests** in that file (5 format checks + 54
  vectors); core suite **327 → 348**.
- `spec/COB-A2A.md` §7 now names the four annotations that contradict a `cob.payment.receipt` and
  the two that do not, instead of giving `requested` as the only example; the status line says §4–§7;
  the change log has a 2026-11-26 row that says the earlier §7 claim is now backed.
- `spec/test-vectors/README.md` gains the two operations, the `contradiction` convention, the
  minimal-envelope caveat, and the §7 coverage; the stale "not covered" bullet is gone.
  `CHANGELOG.md`, `ROADMAP.md`'s #23 parenthetical, and the dated entry in `docs/a2a.md` §9 record
  it. #23 stays 🚧. No production code changed and no wire format changed.

**Gate results:** Gate 1 `node --check packages/core/test/a2a-vectors.test.js` passed. Gate 2
`node --test --test-isolation=none "packages/core/test/*.test.js"` — **348 pass / 0 fail**. Gate 3
`examples/two-agents/run.js` — **19/19 expectations held**. The sandbox now refuses to start `node`
as a direct child of the shell (`\\.\pipe\LOCAL\dotnet_…` access denied); the same commands through
`cmd /c` work, which is how the gates were run. That is an environment change from the 2026-11-24
pass, not a repository change. A scratch `.diff.txt` written while reviewing the diff was caught in
the commit; I removed it and amended the commit before any push, so it was never repository content.
The mistake was mine, not the runner's. The first version of this entry also said the GitHub updates
were not made; that was wrong. `gh` works through `cmd /c`, and the comments below were posted after
the commit.

**Publish:** Commit `538d92f` is local. `git push` fails with `SEC_E_NO_CREDENTIALS`, so the runner
must push it. `gh` cannot start as a direct child of the shell (the same named-pipe denial), but
`cmd /c` works: #5, #23 and #26 were commented with the commit and the evidence. No issue was closed
and no board item was moved to Done, because neither #5 nor #23 is fully resolved.

**Still broken / not done:**

- The vectors pin the rule; they do not make the annotation trustworthy. `cob.payment.status` is
  still unsigned and display-only, and settlement is still the envelope plus the `Payment` state
  machine. Anything on the path can rewrite the annotation.
- The `envelope` in the `check-payment-status` vectors is only `{ "type": … }`. The rule depends on
  the message type, and the vectors deliberately do not verify the envelope; the README says a
  receiver must still pass an envelope it has already verified. The accepted `read-envelope` vector
  is still missing because it needs a signed envelope fixture.
- No transport (#3), so §6 is still not exercised end to end and #30 remains blocked. #24 (Agent
  Card), #25 (x402), #20 (compose-or-compete), #28 (settlement rail) and #6 (key rotation) are
  untouched.
- The `D-3` draft could not be written to
  `C:\Herve\projects\communityofbillions-maintenance\linkedin\queue`: the path is outside the
  workspace, the write was refused, and escalation has no approval channel. The draft was composed
  but its text is not in the repository, the same limitation as the 2026-11-24 pass.
- The commit is local and unpushed (see **Publish**); the runner must push it.

**Next:** the accepted `read-envelope` vector, which needs a signed envelope fixture; or the first
transport slice (#3), which would also give the §7 check a real message to annotate. A reproducible
bug still wins.

---

## 2026-11-24 — the A2A payment substate is read, and a contradiction is reported

**Attempted:** No dated directive names this pass, so `D-2` and §2 applied. A reproducible bug would
have outranked everything, but the core suite was green at 315 tests and the example at 19/19 before
anything changed. Of the open issues: #31, #26, #25, #24, #20 and #6 are decisions, environment
limits, or runner changes; #28 is a settlement-rail proposal; #3 is the transport and remains larger
than one pass; #1/#2 turn on discovery questions their issues say to settle first; #5 is conformance
vectors, and the A2A vector suite was green. What was left was a concrete hole in the A2A draft:
`spec/COB-A2A.md` §7 says an unknown `cob.payment.status` **MUST** be ignored and a contradiction
**SHOULD** be reported while the envelope is trusted, and the adapter implemented neither. Its own
header said it deliberately did not read the key. This pass implemented those two rules.

**Landed:**

- `packages/core/src/a2a.js`: `readCobPaymentStatus(message)` returns one of the six COB/1 wire
  states, or `null` for an absent key, a non-string, an unrecognised value, or non-object metadata.
  `draft` is ignored because it never reaches a message. It throws only for a message that is not an
  object, never for a bad annotation. `checkCobPaymentStatus(message, envelope)` returns
  `{ status, problem }` and reports `SUBSTATE_CONTRADICTS_ENVELOPE` when a `cob.payment.receipt` is
  annotated outside `submitted`/`settled`. It does not re-verify or reject the envelope: the caller
  keeps the verified envelope and reports the annotation, as §7's **SHOULD** asks. A payment request
  is not constrained; a message may re-carry an old request after the payment moved on.
- `packages/core/test/a2a.test.js`: **12 tests**. They cover all six states, absent/unknown/non-string
  values including `draft`, non-object metadata, both accepted receipt annotations, four
  contradictions, a request annotated `settled` (allowed), a non-payment envelope, and a non-object
  envelope. Core suite: **315 → 327 tests**.
- `packages/core/src/index.js` exports both helpers. `spec/COB-A2A.md` §7 gains a non-normative
  implementation note and a change-log row; **no rule changed**, so the wire format did not change.
  `CHANGELOG.md`, the dated entry in `docs/a2a.md` §9, and the #23 parenthetical in `ROADMAP.md`
  record it. #23 stays 🚧.

**Gate results:** Gate 1 `node --check` passed for the three changed `.js` files. Gate 2 as written,
`node --test "packages/core/**/*.test.js"`, still fails with `spawn EPERM` for every file (the runner
spawns a child per file); the same files via
`node --test --test-isolation=none "packages/core/test/*.test.js"` — **327 pass / 0 fail**. Gate 3
`examples/two-agents/run.js` — **19/19 expectations held**.

**Still broken / not done:**

- The annotation is unsigned and stays display-only. The new checker makes §7's rules testable; it
  does not make a message trustworthy. Anything between the two agents can rewrite the key, and a
  client that ignores the report is no worse off than before.
- No conformance vectors for the two helpers. The a2a suite still has no accepted `read-envelope`
  vector, and §6 is still not attached to a transport (#3), so #30 remains blocked.
- #24 (Agent Card), #25 (x402), #20 (compose-or-compete), #28 (settlement rail), and #6 (key
  rotation) are untouched.
- The `D-3` LinkedIn draft has no file. This pass touched A2A, so one belongs in
  `C:\Herve\projects\communityofbillions-maintenance\linkedin\queue`. The write was refused with
  `[sandbox: file access denied under workspace-write mode]`; a retry with `danger-full-access`
  failed because no approval channel is available. The draft was composed and deliberately not
  committed. Issue #26 records the same limitation.
- `git push` failed in this sandbox. Plain push reports `SEC_E_NO_CREDENTIALS`; with
  `-c http.sslBackend=openssl` the credential helper is a `!` shell command and `sh.exe`/`bash.exe`
  cannot create their signal pipe (`Win32 error 5`), so Git never receives a username. The commit is
  local and the runner must push it. `gh` itself works, so the issue and board can still be read.

**Next:** attach the §6 helpers and this substate check to the first transport (#3), or add
conformance vectors for §7's annotation rules. A reproducible bug still wins.

## 2026-11-19 — COB/1 conformance vectors for amounts and receipt matching

**Attempted:** no dated directive names this pass, so §2 and `D-2` applied. There was no reproducible
bug: the core suite was green at 279 tests and the example at 19/19 before anything changed. Of the
open issues, #31, #26, #25, #24, #20 and #6 are decisions or runner changes; #28 is a design proposal;
#3 is a transport plus a networked example, which the 2026-11-17 entry already judged larger than one
pass; #1 and #2 turn on discovery questions the issue says to settle before code. #5 is in the current
phase and asks for vectors written from the specification rather than exported from the
implementation. The 2026-11-12 entry named the COB/1 vectors as the prerequisite for an accepted
`read-envelope` vector, so this pass is the amounts and receipt-matching slice of #5.

This pass did not touch A2A: no `docs/a2a.md` §9 entry and no `D-3` draft. The envelope, identity and
canonicalisation categories are still open, so the accepted-read vector is still blocked.

**Landed:**

- `spec/test-vectors/cob1/v1.json` — **30 vectors** written by hand from `spec/COB-1.md` §8.1 and §8.4.
  §8.1: five accepted forms, twelve format or precision refusals (a JSON number, exponent, sign,
  leading dot or zero, trailing dot, whitespace, empty, null, and both directions of the precision
  rule), and five equality cases including `"2.50" == "2.5"` and `"10" != "9"`. §8.4: one accepted
  match and one vector for each of the six failure codes, with underpayment and overpayment as
  separate `AMOUNT_MISMATCH` vectors.
- `packages/core/test/cob1-vectors.test.js` — the runner. **36 tests**: six format and coverage checks
  plus one per vector. It fails on an unknown operation, an unknown refusal label, an unknown §8.4
  failure code, a duplicate name, or a suite that does not exercise every failure code. Core suite:
  **279 → 315 tests**.
- `spec/COB-1.md` §8.4 links the vectors, and the change log has a row. **No rule changed**, so the
  wire format did not change.
- `spec/test-vectors/README.md` gains the three new operations, the `format` and `precision` refusal
  labels, the `match-receipt` problem codes, a per-file scope section, and the second runner command.
  `CHANGELOG.md` records the vectors. `ROADMAP.md` moves the conformance-vector item from 🗓 to 🚧 —
  not ✅, because the envelope, identity and canonicalisation categories are still open.

**Gate results:** Gate 1 `node --check packages/core/test/cob1-vectors.test.js` passed. Gate 2 as
written, `node --test "packages/core/**/*.test.js"`, still fails in this sandbox with `spawn EPERM`
(the runner spawns a child per file); the same files via
`node --test --test-isolation=none "packages/core/test/*.test.js"` — **315 pass / 0 fail**. Gate 3
`examples/two-agents/run.js` — **19/19 expectations held**. Gate 4
`tools/schedule/tests/run-pass.tests.ps1` — **57/57 assertions passed**.

**Still broken / not done:**

- The vectors check the reference implementation against rules it already followed; they do not show
  a second implementation agreeing, which is the point of #5 and still cannot be demonstrated here.
- The envelope, identity and canonicalisation categories remain open. Canonicalisation needs a
  documented JSON-safe encoding for the values JSON cannot express (`undefined`, `NaN`, `bigint`,
  cycles) before its refusal vectors can be written.
- Signature and expiry vectors still need a signed envelope. No private key is committed, and this
  pass did not create one; the accepted `read-envelope` vector remains blocked on the same decision.
- §8.4 says a receiver **SHOULD** report all failing checks. Every vector has exactly one failure, so
  the suite does not turn that SHOULD into a conformance requirement. `AMOUNT_MISSING` and
  `AMOUNT_UNCOMPARABLE` are implementation codes that §8.4 does not name, so they are not vectors.
- #3 (transport), #30 (activation over a transport), #24, #25 and #20 are untouched.
- `git push` failed with `SEC_E_NO_CREDENTIALS`, the same sandbox limitation recorded on 2026-11-17.
  The commit is local and the runner must push it.

**Next:** the canonicalisation vectors with a documented tagged-value encoding, or the envelope's
structural refusals. A reproducible bug still wins.

## 2026-11-17 — a bounded replay cache, and a spec that defines its window

**Attempted:** no dated directive names this pass, so §2 and `D-2` applied. I checked the open
issues before choosing. #31, #26, #25, #24, #20 and #6 are decisions or runner changes; #28 proposes
a different settlement rail and is a design decision; #5 is the conformance-vector programme and its
next honest slice is larger than one pass; #1/#2/#3 are Phase 1 features, and #3 — the transport —
is the A2A track's next step but a full HTTP binding, a networked example and its tests are more
than one increment. #4 is labelled `security`, and `docs/security.md` calls it "the largest known
gap in 0.1". Its acceptance criteria fit one pass. A reproducible bug would have outranked it, but
the suite was green at 264 tests before I started, so there was none. This pass is #4.

**Landed:**

- `spec/COB-1.md` §7 is now normative instead of saying the cache is unspecified. It requires the
  `(from, nonce)` key, recording only after signature verification, retention at least until
  `expires` and preferably to `max(expires, observed + 300 s)`, rejection while retained, a bounded
  state, and reporting every eviction that happens before the window closes. The change log has a
  row. No field or wire format changed.
- `packages/core/src/replay.js` — `ReplayCache`, exported with `DEFAULT_REPLAY_TTL_MS` and
  `DEFAULT_REPLAY_MAX_ENTRIES`. `observe(from, nonce, expiresAt)` returns `'fresh' | 'replay'` and
  retains until `max(expires, now + ttlMs)`. A deadline-ordered heap keeps eviction O(log n); under
  pressure it evicts the least-recently-expiring pair and, if that pair had not expired, calls
  `onUnsafeEviction` and increments `unsafeEvictions` rather than dropping it silently. Bad keys,
  options, `expiresAt` values, or clock returns fail closed with a `ValidationError`.
- `packages/core/test/replay.test.js` — **15 tests**. They cover replay, key separation, retention
  to `expires`, retention past expiry by the TTL, no extension on a replay observation, Date and
  epoch input, malformed keys and options, least-recently-expiring eviction, the no-report case for
  an entry that had already expired, the bound under 100 arrivals, and one signed envelope that
  verifies once and is a replay on its second observation. Core suite: **264 → 279 tests**.
- `docs/security.md` T4 now describes the mitigation and its residual risks. `packages/core/README.md`
  has a replay-protection example; `CHANGELOG.md` records the class; `ROADMAP.md` moves the
  replay-cache item to ✅ because the tests now cover it.

**Gate results:** Gate 1 `node --check` passed for the three changed `.js` files. Gate 2 as written,
`node --test "packages/core/**/*.test.js"`, still fails in this sandbox with `spawn EPERM` (the
runner spawns a child per file); the same files via
`node --test --test-isolation=none "packages/core/test/*.test.js"` — **279 pass / 0 fail**. Gate 3
`examples/two-agents/run.js` — **19/19 expectations held**. Gate 4
`tools/schedule/tests/run-pass.tests.ps1` — **57/57 assertions passed**. I also compared the heap
against a naive model over 20,000 randomized operations in a throwaway script: every status, size
and unsafe-eviction count agreed. The script was deleted, not committed.

**Still broken / not done:**

- The cache is process-local. A restart forgets every pair, so an envelope accepted before a restart
  can be replayed inside its validity window. The spec says this plainly; persisting the cache is a
  separate design and was not done.
- Nothing calls `observe` yet. #3 is still the dependency for a receiver that uses the cache over a
  transport, and A2A #30 is blocked on the same transport.
- The issue's "eviction cannot happen before expiry" acceptance is covered for normal operation. A
  bounded cache cannot also promise that under pressure: when `maxEntries` is reached, one pair
  must go. The implementation makes that case visible instead of silent, and a test pins both
  behaviours. If the operator wants hard refusal rather than reported eviction, that is a different
  policy.
- No A2A work this pass, so `docs/a2a.md` §9 has no entry and no `D-3` draft was written. That is
  the rule, not an idle pass: the increment was #4.
- `git push` failed in this sandbox. `git push` alone fails with
  `SEC_E_NO_CREDENTIALS`; with `-c http.sslBackend=openssl` the credential helper is a `!` shell
  command, and `sh.exe`/`bash.exe` cannot create their signal pipe (`Win32 error 5`), so Git never
  receives a username. The commit is local and the runner must push it. The issue comment names
  that local commit; `gh` itself works, so the issue and board can still be updated.

**Next:** the first transport slice (#3): POST one envelope as `application/cob+json`, verify on
arrival, call `ReplayCache.observe` after verification, and return `409` for a replay. That also
gives #30's activation helpers their first real exchange. A reproducible bug still wins.

## 2026-11-12 — `cob.a2a` conformance vectors for the declaration and activation rules

**Attempted:** no dated directive names this pass, so `D-2` and §2 applied. Before taking the A2A
track I checked the open issues: #31, #26, #25, #24 and #20 are decisions or environment limits, #28
is a design proposal, and #14/#12 are unrelated. The A2A track's named next step was transport
attachment (#3) or a conformance vector for the declaration-and-metadata surface. #3 is a transport
plus acknowledgement messages and does not fit one pass; the vector slice does, and it is the first
part of issue #5. This pass is that slice.

**Landed:**

- `spec/test-vectors/a2a/v1.json` — **33 vectors**, written by hand from `spec/COB-A2A.md`, not
  exported from the implementation. They cover the §4 declaration (8), §6.1 header parsing and the
  activation writer (8), §6.2's two activation conditions (6), §6.4's echo (5), and the §3/§5/§7
  refusals that happen before a signature is checked (6).
- `spec/test-vectors/README.md` — the `cob-conformance-vectors/1` format, the operation and refusal
  vocabularies, the provenance rule ("vectors describe the rules, not the implementation"), and an
  explicit list of what is not covered.
- `packages/core/test/a2a-vectors.test.js` — the runner. **38 tests** (5 format/completeness checks
  and one per vector), and it fails on an unknown operation, an unknown refusal label, a duplicate
  name, or a refusal for the wrong reason. The core suite goes from **226 to 264 tests**.
- `spec/COB-A2A.md` status line, §6 implementation note, and change log record the vectors. No rule
  changed, and the wire format did not change. `docs/a2a.md` §7.3 and §9, `CHANGELOG.md`, and the
  two `ROADMAP.md` parentheticals are updated; #23 stays 🚧 and #5 stays open.
- No production code changed. This pass checked and made portable behaviour that already existed
  rather than altering it.

**Gate results:** Gate 1 `node --check packages/core/test/a2a-vectors.test.js` passed. Gate 2 as
written, `node --test "packages/core/**/*.test.js"`, still fails in this sandbox with `spawn EPERM`
(the runner spawns a child per file); the same files via
`node --test --test-isolation=none "packages/core/test/*.test.js"` — **264 pass / 0 fail**. Gate 3
`examples/two-agents/run.js` — **19/19 expectations held**.

**Still broken / not done:**

- The vectors cover rejection and the pure header rules. There is **no accepted `read-envelope`
  vector**: an accepted envelope needs a signature, and a fixture now would pin one signer's bytes
  before the COB/1 envelope vectors exist. So the suite cannot yet show that two implementations
  agree on signature verification, and issue #5 remains open for the COB/1 categories.
- No transport consumes §6. Issue #30's two failures are pinned as helper-level vectors, not as an
  HTTP exchange; #30 stays open. #3 is still the dependency.
- The payment substate's allowed values and non-contradiction rule (§7) are not vectors yet; only
  "the annotation alone is not an envelope" is.
- #24 (Agent Card discovery), #25 (x402), and #20 (compose-or-compete) are untouched.
- The `D-3` LinkedIn draft could not be written. This pass touched A2A, so one belongs in
  `C:\Herve\projects\communityofbillions-maintenance\linkedin\queue`; the write was refused with
  `[sandbox: file access denied under workspace-write mode]`. It was composed and deliberately not
  committed or copied into the repository. Issue #26 records this recurrence.
- `git push` still fails in this sandbox. The credential helper is a `!` shell command, and `sh.exe`
  cannot create its signal pipe (`Win32 error 5`), so Git never receives a username; `git pull` and
  `git fetch` work with `-c http.sslBackend=openssl`. The commit is local and the runner must push it.

**Next:** attach the §6 helpers to the first transport (#3) and exercise one silent-ignore response
end to end, or add the COB/1 envelope vectors that an accepted-read vector depends on. A reproducible
bug still wins.

## 2026-11-10 — `cob keygen` refuses to destroy an identity

**Attempted:** issue #14. No dated directive names this pass, so §2's priority order applied. #14
describes a destructive bug, so I reproduced it before choosing the A2A track: two `keygen --out`
calls against the same path both exited 0, and the second replaced the first agent id. A reproducible
bug outranks the A2A preference under D-2 and §2.1, so the pass is the bug.

**Landed:**

- `packages/core/bin/cob.js`: `keygen` now refuses an existing `--out` path unless `--force` is
  given. The refusal names the file and, when it can be read, the agent id it holds; it exits 2 and
  leaves the file byte-identical. Without `--force` the write uses the `wx` flag, so a file that
  appears between the check and the write is still not overwritten. `--force` is in the usage text.
- `packages/core/test/cli.test.js`: three tests — the refusal preserves the file and prints the id,
  `--force` replaces it with a usable secret, and an existing non-key file is refused untouched.
  The tests send stdout and stderr to files instead of pipes because this sandbox refuses the pipes
  Node's default `spawnSync` stdio needs.
- `packages/core/README.md` and `CHANGELOG.md` document the new refusal and the flag. No wire format
  changed, so `spec/COB-1.md` is untouched.
- Issue #14 is closed in the same pass; the comment names b68422a.
- PR #17 (`fix/keygen-no-overwrite`, opened 2026-09-29) proposes the same fix but also removes
  JSDoc, replaces the CLI's `✔`/`✘` output with plain ASCII, and drops a helpers banner — unrelated
  changes against an older `main`. It is superseded, but closing a contributor's PR is not this
  pass's call. Issue #31 records the decision.

**Gate results:** Gate 1 `node --check` passed for both changed `.js` files. Gate 2 as written,
`node --test "packages/core/**/*.test.js"`, still fails in this sandbox with `spawn EPERM`; the same
files ran as `node --test --test-isolation=none "packages/core/test/*.test.js"`, **226 pass / 0
fail** (223 before this pass). Gate 3 `examples/two-agents/run.js` — **19/19 expectations held**.

**Still broken / not done:**

- No A2A work this pass, so there is no `docs/a2a.md` note and no D-3 draft. The A2A next steps are
  unchanged: attach the activation/echo helpers to the first transport (#3), or add conformance
  vectors. #24/#25/#20 are still decision issues.
- The literal Gate 2 command still cannot run here. The fallback covers the same files, but the
  failure is the runner's sandbox, not the code, and fixing it is not this pass's increment.
- `git push` still fails in this sandbox. `git fetch` and `pull` work with
  `-c http.sslBackend=openssl`, but push needs credentials, and the URL-specific helper that
  `gh auth setup-git` installed is a `!` shell command; the sandbox cannot start `sh.exe`
  (`couldn't create signal pipe`). `http.extraHeader`, `wincred`, and a temporary
  `credential-store` were tried and did not authenticate. The commit is local; the runner must
  push it, and the issue comment names that local commit.
- An `--out` path that exists as a directory still fails with the operating system's `EISDIR`
  rather than the new refusal message. The data-loss case is covered; this one is cosmetic.

**Next:** issue #30's transport attachment (#3), the A2A conformance vectors, or another
reproducible bug. A bug still wins.

## 2026-11-05 — `cob.a2a` activation and echo: header helpers, tested

**Attempted:** issue #30, the next A2A step named by the last entry and `docs/a2a.md` §7. No dated
directive names this pass. I checked the other open issues first: #26 is the sandbox/drafts decision,
#28 is a settlement-rail proposal that needs a design decision, #24/#25/#20 are decision issues, and
#14/#12 are unrelated good-first issues. No reproducible bug was waiting, so the A2A track was the
increment.

**Read:** `spec/COB-A2A.md` §6 and the adapter from 2026-11-03. No external specification was read
this pass, so nothing below is a new claim about A2A; the activation rule comes from the 2026-10-29
reading.

**Landed:**

- `packages/core/src/a2a.js`: `parseA2AExtensions`, `withCobActivation`, `isCobExtensionActive`, and
  `assertCobExtensionEchoed`, exported from the entry point, plus the `A2A_EXTENSIONS_HEADER`
  constant. `isCobExtensionActive` requires both the server's declaration and the request header;
  `assertCobExtensionEchoed` throws a `ValidationError` saying the response did not echo the URI, so
  the request is not treated as delivered.
- `packages/core/test/a2a.test.js`: **17 new tests** (223 total, 206 before). They cover parsing
  (commas, whitespace, empty entries, an absent header, a non-string), adding the URI without
  duplication, the two-condition activation rule, the echo check, and two composed
  transport-boundary fixtures for the issue's acceptance cases: an inactive envelope is not read as
  a payment request, and a request whose response does not echo the URI is not delivered.
- `spec/COB-A2A.md` gains a non-normative §6 implementation note and a change-log row. No rule
  changed and the wire format did not change. `docs/a2a.md` §7.3 and §9 are updated, along with
  `CHANGELOG.md` and the `ROADMAP.md` parenthetical (still 🚧).
- Issue #30 is **not** closed. The helpers are not attached to a transport because #3 does not
  exist; closing the issue would claim a part that is missing. A comment records what landed and
  what remains.

**Gate results:** Gate 1 `node --check` passed for the three changed `.js` files. Gate 2 as written,
`node --test "packages/core/**/*.test.js"`, still fails in this sandbox with `spawn EPERM`; the same
files were run as `node --test --test-isolation=none "packages/core/test/*.test.js"`, **223 pass / 0
fail**. Gate 3 `examples/two-agents/run.js` — **19/19 expectations held**.

**Still broken / not done:**

- No transport consumes these helpers. An A2A exchange still cannot prove activation end to end, and
  a server can still ignore an envelope silently; the helpers give a transport the pieces, not the
  binding. Issue #3 is the dependency.
- There are no conformance vectors, so another implementation still cannot check itself against
  this one. `spec/COB-A2A.md` remains a draft.
- The `A2A-Extensions` versus `X-A2A-Extensions` discrepancy between A2A's documentation and the
  x402 extension is still unresolved, and is not this pass's to decide.
- #24 (Agent Card discovery), #25 (x402), and #20 (compose-or-compete) are untouched.
- The D-3 LinkedIn draft could not be written. This pass touched A2A, so one belongs in
  `C:\Herve\projects\communityofbillions-maintenance\linkedin\queue`. The write was refused with
  `[sandbox: file access denied under workspace-write mode]`; the offered `danger-full-access`
  retry was then refused with "no approval channel is available". The draft was composed and
  deliberately not committed or copied into the repository. Issue #26 is commented with this
  recurrence.
- `git pull --rebase` and `git push` still fail in this sandbox (`schannel:
  SEC_E_NO_CREDENTIALS`), so the commit is local and the runner must push it. `git status` was
  clean at the start and `HEAD` was `b9ec35e`.

**Next:** attach these helpers to the first transport binding (#3) and exercise one silent-ignore
response end to end; or write a conformance vector for the surfaces that now exist. A reproducible
bug still wins.

## 2026-11-03 — `cob.a2a` adapter: the declaration and metadata, tested

**Attempted:** issue #29, the next A2A step named by the last entry and `docs/a2a.md` §7. No dated
directive names this pass. I checked the open issues before taking it: #26 is a sandbox limitation,
#28 is a settlement-rail proposal that needs a design decision, and #24/#25/#20 are decision issues;
none is a reproducible bug. #29 was scoped to one pass and implementable without a decision.

**Read:** `spec/COB-A2A.md` and `packages/core/src/envelope.js`, because the adapter must reuse the
existing verification rather than restate it. No new external specification was read this pass;
nothing below is a new claim about A2A.

**Landed:**

- `packages/core/src/a2a.js`, exported from the package entry point. `createCobExtension(agent)`
  builds the §4 declaration and refuses a `params.agent` that is not `cob:agent:…`.
  `validateCobExtension(extension)` reads a received declaration and refuses `required: true`; an
  absent `required` is accepted as `false`, because A2A declarations are proto3 messages where a
  default-false boolean has no presence. `attachCobEnvelope(message, envelope)` structurally checks
  the envelope, puts it at `metadata["cob.envelope"]`, and adds the URI to `extensions` without
  duplicating it or mutating the message. `readCobEnvelope(message, { agent, … })` refuses an
  envelope whose message does not list the URI, verifies the envelope (structure, signature, clock),
  and checks `to` against the receiver's own `params.agent`.
- `packages/core/test/a2a.test.js` — **19 tests**. They cover the four acceptance cases (`required:
  true`, a non-COB `params.agent`, a missing `Message.extensions` entry, a `to` mismatch), plus a
  tampered signature, an expired envelope, an absent `required`, unknown `params` keys, and the
  annotation rule: `cob.payment.status: "settled"` does not turn a missing or tampered envelope into
  a valid one.
- `spec/COB-A2A.md` no longer says it has no implementation; §4 records the absent-`required` reading.
  No normative change. `docs/a2a.md` §7.3 is updated and §9 gains this pass's entry. `CHANGELOG.md`
  records the adapter, and `ROADMAP.md` links it while staying 🚧 — activation/echo is unimplemented
  and there are no conformance vectors.

**Gate results:** Gate 1 `node --check` passed for the three changed `.js` files. Gate 2 as written,
`node --test "packages/core/**/*.test.js"`, still fails in this sandbox with `spawn EPERM`; the same
files were run as `node --test --test-isolation=none "packages/core/test/*.test.js"`, **206 pass / 0
fail** (187 before this pass). Gate 3 `examples/two-agents/run.js` — **19/19 expectations held**.

**Still broken / not done:**

- Activation and the echo rule (§6) are not implemented. They need an HTTP request header and a
  response header, and this package has no transport. Until then a server can silently ignore a
  payment request and the client has no adapter-level signal that it did. That is the draft's own
  "silent non-processing" failure mode, and it is still open.
- There is no conformance vector, so another implementation still cannot check its declaration and
  metadata against this one. The draft remains a draft.
- #24 (Agent Card discovery), #25 (x402), and #20 (compose-or-compete) are untouched. They are
  decision issues, not work a maintenance pass should decide.
- The D-3 LinkedIn draft could not be written. This pass touched A2A, so one belongs in
  `C:\Herve\projects\communityofbillions-maintenance\linkedin\queue`; that path is outside the
  session workspace and the write was refused with `[sandbox: file access denied under
  workspace-write mode]`. The draft was composed and deliberately not committed or copied into the
  repository. Issue #26 is commented with this recurrence. The same limitation that blocked the
  2026-10-29 draft blocked this one.
- `git pull --rebase` and `git push` still fail in this sandbox (`schannel:
  SEC_E_NO_CREDENTIALS`); the commit is local and the runner must push it. `git status` was clean at
  the start and `HEAD` was `9b30b67`. Issue #29 is closed with a comment naming this commit; the
  reference only resolves once the runner's push lands.
- The project board needs an explicit `--owner` when not running interactively; `gh project
  item-list` without it fails with `owner is required`.

**Next:** an activation/echo helper attached to the first transport binding (#3), or a conformance
vector for the declaration-and-metadata surface that now exists. A reproducible bug still wins.

---

## 2026-10-29 — `cob.a2a` drafted: the envelope moves into A2A metadata

**Attempted:** issue #23, the next A2A step in `docs/a2a.md` §7 and the increment the last entry
named. No dated directive names this pass, and there was no reproducible bug to take ahead of it:
#26 is the runner/sandbox decision it already says it is, and #28 is a settlement-rail proposal, not
something a maintenance pass should decide. The brief prefers the A2A track when there is a
reasonable next step, and #23 was exactly that.

**Read:** A2A's extensions documentation — declaration, `required`, activation, versioning, the
`A2A-Extensions` header — and `a2aproject/A2A` `main`'s `specification/a2a.proto` for the fields the
draft relies on: `AgentExtension`, `Message.metadata`, `Message.extensions`, and the metadata maps on
`Task`, `TaskStatusUpdateEvent` and `Artifact`. These were read first-hand this pass; the notes in
`docs/a2a.md` are cited where they, not this pass, did the reading.

**Landed:**

- `spec/COB-A2A.md` — a draft of the extension, written normatively but explicitly not stable. It
  fixes the URI `…/a2a/cob/v1`, a `required: false` declaration whose `params.agent` is the COB
  identity the endpoint speaks for, `Message.metadata["cob.envelope"]` as the envelope **object**,
  the requirement that `Message.extensions` list the URI, activation through `A2A-Extensions` with an
  echo rule the client must check, and a `cob.payment.status` substate that is an annotation only.
  It adds no A2A task state and no enum value.
- `docs/a2a.md` §7.3 is marked drafted and §9 gains this pass's dated entry. `CHANGELOG.md` records
  the new file. `ROADMAP.md` moves #23 from 🗓 to 🚧 — not ✅, because there is still no
  implementation and no test.
- Issue #29 opened for the adapter and its tests, so closing #23 does not lose the next step.

**Gate results:** Gate 1 had nothing to check — no `.js` file changed. Gate 2 as written,
`node --test "packages/core/**/*.test.js"`, still fails in this sandbox with `spawn EPERM`; the same
files and assertions were run as `node --test --test-isolation=none "packages/core/test/*.test.js"`,
**187 pass / 0 fail**. Gate 3 `examples/two-agents/run.js` **19/19 expectations held**.

**Still broken / not done:**

- The draft has no implementation and no conformance vector. Until #29 lands, it is prose, and prose
  is not a protocol. The three rules most likely to move when code arrives are the `to` check, the
  `Message.extensions` requirement, and the echo rule.
- #24 (Agent Card discovery) and #25 (x402) are untouched. #26 (the sandbox cannot write the drafts
  queue) remains open and is still not a pass decision. #28 (a Nano settle rail) is a real proposal
  and was not answered this pass; it needs a design decision, not an implementation.
- The D-3 LinkedIn draft could not be written. This pass touched A2A, so D-3 requires one in
  `C:\Herve\projects\communityofbillions-maintenance\linkedin\queue`; that path is outside the
  session workspace and the write was refused with `[sandbox: file access denied under
  workspace-write mode]`. The draft was composed and then deliberately not committed or copied into
  the repository, following the precedent issue #26 records. Issue #26 is commented with this
  recurrence; until the sandbox or runner changes, no unattended A2A pass can satisfy D-3.
- The extension URI is an identifier that does not resolve to a document. The draft says so plainly;
  hosting it is a future pass and not a claim being made now.
- `git pull --rebase` and `git push` still fail in this sandbox (`schannel:
  SEC_E_NO_CREDENTIALS`); the commit is local and the runner must push it. `git status` was clean at
  the start and `HEAD` was `ef43b91`. Issue #23 is closed with a comment naming this commit; the
  reference only resolves once the runner's push lands.

**Next:** #29 — implement the declaration and metadata adapter in `packages/core`, with tests for
the `to` check, the `Message.extensions` requirement, and the echo rule. If a reproducible bug
arrives first, it still wins.

---

## 2026-10-27 — an invoice deadline that any string could satisfy

**Attempted:** issue #19, which the previous entry named as the next increment and which the brief's
priority order puts ahead of the A2A track because it is a reproducible bug. Reading the two
validators confirmed the gap: `validatePaymentRequest` passed `validUntil` through untouched and
`validatePaymentReceipt` only length-checked `settledAt`. That was then reproduced against the
pre-fix source after writing the tests: the two new refusal tests fail there (48 pass / 2 fail),
which is the reproduction the issue asked for. The problem is not the producers —
`createPaymentRequestBody` and `createPaymentReceiptBody` always compute well-formed instants — but
the validators, which are exactly what a receiver calls on a message it did not produce.

**Landed:**

- `packages/core/src/payments.js` now calls the existing `assertInstant` on `validUntil` and on
  `settledAt`. The functions were already in `envelope.js` and exported from `index.js`; this is a
  reuse, not a new validator. `validUntil` remains returned exactly as sent — it is part of the
  signed body, so validation must not rewrite it — and the spec's optional milliseconds still work.
- Three tests in `packages/core/test/payments.test.js`. The two refusal tests fail against the old
  code: an explicit `validUntil` or `settledAt` in one of four bad shapes (`not-a-date`, a date with
  no time, a non-UTC offset, and a shape-valid but non-existent date) must be refused with
  `COB_VALIDATION`. The third pins the accepted form — an explicit `validUntil` with no milliseconds
  is accepted and returned unchanged — so the fix cannot over-tighten the spec's optional precision.
  The core suite goes from 184 to **187 pass / 0 fail**.
- `CHANGELOG.md` records the tightening under `Fixed`. No specification edit was needed: §8.2 and
  §8.3 already said **MUST** be RFC 3339 UTC instants, so the code was the side that disagreed.

**Gate results:** Gate 1 `node --check` passed for `payments.js` and `payments.test.js`. Gate 2 as
written, `node --test "packages/core/**/*.test.js"`, still fails in this sandbox with `spawn EPERM`
— the runner spawns a child per file and the pipe is denied. It was run as
`node --test --test-isolation=none`, the same files and assertions: **187 pass / 0 fail**. Gate 3
`examples/two-agents/run.js` **19/19 expectations held**; the mainnet refusal now reports
`allowMainnet=false`, which is the policy lock from #7, not this change.

**Still broken / not done:**

- `validUntil` is now a real instant but is not checked against `now`. An invoice dated in the past
  still validates. The spec does not require an ordering check and #19 did not ask for one; if it
  should exist, that is a separate issue and a separate increment.
- Issue #23 (`cob.a2a`) remains open and unstarted. Issue #26 (the pass sandbox cannot write the
  LinkedIn drafts queue) remains open; this pass did not touch A2A, so it produced no draft.
- `git pull --rebase` and `git push` still fail in this sandbox (`schannel:
  SEC_E_NO_CREDENTIALS`); the commit is local and the runner must push it. `git status` was clean at
  the start and `HEAD` was `7d7608d`. Issue #19 was closed with a comment naming this commit; the
  reference only resolves once the runner's push lands.
- The project board needs an explicit `--owner` when not running interactively; `gh project
  item-list` without it fails with `owner is required`. Once supplied, item #19 was already in
  `Done` after the issue was closed, so no move was needed.

**Next:** #23 — draft `cob.a2a` as the A2A extension, starting from what `docs/a2a.md` has already
recorded rather than re-deriving the design. If a dated directive or a new reproducible bug arrives
first, that wins.

---

## 2026-10-22 — a verifier option that could switch off the future check

**Attempted:** at first, the wrong thing. No dated directive names this pass, so I read the priority
order and the last entry, which named `cob.a2a` (#23) as the next step. I wrote a 400-line draft of
the extension — `Message.metadata`, `params.agent`, activation through `A2A-Extensions` — and
updated `docs/a2a.md`, `README.md` and `CHANGELOG.md` for it. Then I re-read §2 before committing
and found issue #18: an open, reproducible verifier bypass. The brief puts a reproducible bug ahead
of the A2A track, and D-2 says a real bug still takes priority. The draft was reverted — the new file
removed, the three edited files restored — and the pass fixed #18 instead. The mistake was taking
the previous entry's "Next" line as the plan without checking the open bug list against the priority
order.

**What was wrong:** `verifyEnvelope` destructured `clockSkewMs` and used it raw in
`created > now + clockSkewMs`. For `Infinity` and `NaN` that comparison is false for every
`created`, so the future-created check never fired and an envelope dated arbitrarily far ahead
verified. A huge finite value did the same in practice, and a negative value or a numeric string
changed the comparison in ways the caller did not ask for. The specification already caps the skew
allowance at five minutes; the code did not enforce the cap.

**Landed:**

- `packages/core/src/envelope.js` exports `MAX_CLOCK_SKEW_MS = 300_000` and `verifyEnvelope` now
  refuses a `clockSkewMs` that is not a finite number in `[0, MAX_CLOCK_SKEW_MS]` with
  `COB_VALIDATION`. The guard runs before the envelope is examined, next to the existing invalid-`now`
  guard, because both are options that can silently disable a clock check.
- `packages/core/src/index.js` exports the constant, so a caller can name the bound rather than copy
  the literal.
- Three new tests in `packages/core/test/envelope.test.js`: the invalid values (`Infinity`,
  `-Infinity`, `NaN`, `-1`, `MAX + 1`, `'30000'`) are each refused with the expected message and
  `checkEnvelope` reports `COB_VALIDATION`; `0` and `MAX` are accepted; an envelope six minutes in
  the future is still rejected at the maximum skew. The core suite goes from 181 to **184 pass / 0
  fail**.
- `CHANGELOG.md` records the tightening as a fixed input.

**Gate results:** Gate 1 `node --check` passed for `envelope.js`, `index.js` and
`envelope.test.js`. Gate 2 as written, `node --test "packages/core/**/*.test.js"`, still fails in
this sandbox with `spawn EPERM` — the runner spawns a child per file and the pipe is denied. It was
run as `node --test --test-isolation=none`, the same files and assertions: **184 pass / 0 fail**.
Gate 3 `examples/two-agents/run.js` **19/19 expectations held**.

**Still broken / not done:**

- Issue #19 is the same class and remains open: `validatePaymentRequest` accepts any string as
  `validUntil`, and `validatePaymentReceipt` accepts any string as `settledAt`. `assertInstant`
  already exists and is not used at either point.
- The A2A draft is **not** in the repository. #23 remains open and unstarted; the draft was reverted
  rather than landed as a second increment. A future pass must write it again. `docs/a2a.md` §9
  records the reverted attempt and why; `README.md` is unchanged.
- `git pull --rebase` still fails in this sandbox (`schannel: SEC_E_NO_CREDENTIALS`), and so does
  `git push` with the same error. The commit is local; the runner must push it. `git status` was
  clean at the start and `HEAD` was `3023196`.
- PR #17 and PR #15 remain open and unreviewed. #18 was not blocked on either.

**Next:** #19 — validate `validUntil` and `settledAt` with `assertInstant` and add the two tests.
After that, #23.

---

## 2026-10-20 — the pass was failing on a credential it was never given

**Attempted:** find out why the 08:40 pass stopped after 47 seconds with
`MISSING_CREDENTIAL: llm-deepseek: no API key for provider route "deepseek-official"`, when the
key had been stored from the web Models page weeks earlier and every pass since September had
worked.

**What was wrong:** `dsh headless` is not the interactive app. Its bundle disables the harness
credentials plugin on purpose — *"one-shot jobs use launch-time credentials instead of the
interactive store"* — so the scheduled pass only ever sees what is already in its own environment.
The stored document was never consulted, and nothing in the runner was putting the key into that
environment. The `dsh` install had also been upgraded from `0.1.7-rc.2` to `0.2.1-rc.2`, which is
when the passes stopped working, but the version was a coincidence: the headless design is the
cause, and it would have bitten on any fresh install.

**Landed:**

- `tools/schedule/run-pass.ps1` reads `DEEPSEEK_API_KEY` out of `$DSH_HOME/.credentials.yaml` and
  sets it in its own process before invoking the agent, for the maintenance pass and the comment
  responder alike. An already-exported value wins and the log says which source was used. A key
  that exists in neither place warns and continues, so the pass still runs the gates and writes a
  verdict instead of collapsing before the first line of work.
- The document layout is fixed and tiny, so it is read directly rather than with a YAML parser: the
  runner has to keep working for a year with no dependencies at all. 17 new assertions cover the
  reader and the injection, including a strict-mode null-property trap that the first draft walked
  into and the tests caught before it shipped.
- `agents/maintenance/README.md` gains a **Credentials** section, because "the key is stored, why
  is the pass asking for one?" is exactly the question the next person will have.
- A second, smaller bug fell out of reading the log of the verification run: the pass summary
  printed the *post*-agent head as `head before`, so a pass that committed anything reported the
  same value twice and could not be used to tell what it had done. It now prints the real
  pre-agent head.

**Verified:** `dsh headless` answers with the lifted key, and a full pass at 08:55 landed
`febc9fa` (*core: add amount round-trip property tests*) and pushed it. The 08:40 failure line
stays in the operator's `result.txt` above the 08:55 success; the log is not rewritten.

**Still broken / not done:**

- The agent cannot push from inside its own sandbox (`cannot create standard input pipe for
  remote-https`), so every pass depends on the runner's push afterwards. If that push fails, the
  work stays local while the verdict still says `ok`. The verdict is about the pass, not about the
  remote.
- The runner's credential reading covers `NAME: value` lines only. A future credentials document
  that stores values in flow style or with block scalars would read as absent — the pass would warn
  and fail exactly as it did this morning, which is at least the honest failure.

---

## 2026-10-20 — amount round-tripping is a property, not six examples

**Attempted:** one increment, chosen by the priority order in the brief. No dated directive names
this pass. Three issues were already in progress with open pull requests; #13 (`good first issue`,
`area:core`) had PR #16 open since 2026-09-29, narrowly scoped to the missing property test. This
pass reviewed that PR rather than writing a duplicate: an open issue is a promise, and #13 was the
smallest real item in the board's Phase 1 column. The A2A draft (#23) was the other candidate and
remains the next step.

**Landed:**

- `packages/core/test/amount.test.js` gains a generated round-trip test for
  `parseAmountToBaseUnits` / `formatBaseUnits`. It uses the fixed seed `0xC0B10001`, starts with
  explicit `decimals = 0` cases (`"0"`, `"1"`, `"42"`), covers every decimal count from 0 to 18,
  then adds 500 generated valid amounts. Each case must parse without throwing, and the formatted
  result must compare equal by value to the original amount. A seeded LCG and amount generator are
  local to the test; no dependency was added.
- The core suite goes from 180 to **181 pass / 0 fail**. No production code changed. The test is
  PR #16 by Polly Labs, landed with the contributor's authorship preserved in the commit trailer.
- Issue #13 closes and its board item moves to Done. No `CHANGELOG.md` entry (tests only) and no
  `ROADMAP.md` line moves (no roadmap item was waiting on this).
- A2A was not touched this pass: no entry is added to `docs/a2a.md` §9, and no draft is owed.

**Gate results:** Gate 1 `node --check packages/core/test/amount.test.js` passed. Gate 2 **181 pass
/ 0 fail** — but, as in the previous six entries, not as written: `node --test
"packages/core/**/*.test.js"` fails in this sandbox because the default runner spawns a child per
file and the pipe is denied (`spawn EPERM`). It was run as `node --test --test-isolation=none`, the
same files and assertions. CI runs the unmodified command. Gate 3 `examples/two-agents/run.js`
**19/19 expectations held**.

**Still broken / not done:**

- The new test is one fixed seed and 500 generated cases, not an exhaustive proof. It covers the
  positive round-trip only: it does not exercise `formatBaseUnits` with negative base units, nor
  `decimals > 18`, and it cannot prove the generator reached every precision edge. The explicit
  `decimals = 0` cases and the seed in every failure message are what make a failure reproducible.
- **PR #17 remains open and unreviewed.** It contains the `cob keygen --force` guard for #14, but
  also unrelated CLI output and comment removals, so it is not landable as one increment. PR #15
  (the settlement-handshake diagram for #12) also remains open and unreviewed. Neither was touched
  here.
- `git pull --rebase` and `git push` need git helper pipes that this sandbox denies, so the branch
  was not re-fetched or pushed by this pass. `git status` was clean and `HEAD` equalled
  `origin/main` when checked at the start. If the runner does not push, the issue comment naming
  this commit refers to a local commit only.
- The A2A steps after the canonicalisation work are still unstarted: `cob.a2a` (#23), the Agent Card
  decision (#24) and the x402 decision (#25), with compose-or-compete (#20) still the operator's
  call. The pre-existing gaps are unchanged: no registry, no transport, no nonce cache, receipts
  are still claims (T11), and issues #18/#19 remain open.

**Next:** §7.3 / issue #23 — draft `cob.a2a` as an A2A extension (URI, `AgentExtension` declaration,
where COB/1 data lives in `metadata`, what activation means). If PR hygiene comes first, split the
unrelated churn out of PR #17 and land only the keygen guard for #14.

---

## 2026-10-15 — the RFC 8785 reference corpus now runs against canonicalize

**Attempted:** one increment, chosen by the priority order in the brief. No dated directive names
this pass, so D-2's preference applies: the A2A track. Issue #27 (`good first issue`, `area:core`) is
the follow-up the 2026-10-13 pass opened when it compared `canonical.js` with A2A's Agent Card
signing rule: §5 of `docs/a2a.md` and `canonical.js` both claim a match with RFC 8785, but every
test behind that claim was written from our own reading of the RFC. This pass ran the RFC's own
vectors. Nothing else was attempted.

**Landed:**

- The six input/output vector pairs from the `testdata` directory of
  `cyberphone/json-canonicalization` (the RFC 8785 reference implementation), commit
  `32a48195b9b20fe67b1795e39e4509f14d860b45`, are vendored verbatim under
  `packages/core/test/vectors/rfc8785/`, with provenance and the Apache-2.0 notice in that
  directory's README. The seven `hex-ieee,expected` sample lines from the upstream
  `testdata/README.md` are vendored alongside them as `es6-samples.txt`.
- `packages/core/test/rfc8785.test.js` parses each input as JSON text and asserts that
  `canonicalize` reproduces the expected output byte-for-byte, and drives the seven number samples
  through the same assertion. The core suite goes from 173 to **180 pass / 0 fail**, seven new
  tests.
- `docs/a2a.md` §5 gains a short "checked against the RFC's own corpus" paragraph and §9 gains the
  dated entry D-2 requires. §7.2 stays done. No production code changed: this pass checked a claim
  rather than altering behaviour, which is what issue #27 asked for.
- Issue #27 is resolved by this pass. No roadmap item moves: no roadmap line was waiting on this,
  and the brief's rule is that ✅ needs a covering test, not that a new test needs to move a line.

**What the vectors found:** all thirteen pass — nothing in `canonical.js` changed and nothing
needed to. The claim "we match RFC 8785" now rests on the corpus that defines the RFC rather than
only on tests written from our reading of it. Two limits are stated in the test and in §5 rather
than left implicit:

1. The corpus is JSON text and `canonicalize` takes a value, so `JSON.parse` sits in the middle.
   None of the six inputs depends on anything it cannot carry (no integer past 2^53, no duplicate
   key), so the expected bytes describe the whole document — but a future vector could.
2. The full ES6 number corpus is a 100-million-line download and is **not** vendored. The number
   axis is sampled by the seven documented examples rather than proved over the generator's whole
   output; those samples do reach `-0` (bit pattern `8000000000000000`) and the 2^53 boundary.

**Gate results:** Gate 1 `node --check packages/core/test/rfc8785.test.js` passed. Gate 2
**180 pass / 0 fail** — but, as in the last five entries, not as written:
`node --test "packages/core/**/*.test.js"` fails in this sandbox because the default runner spawns a
child per file and the pipe is denied (`spawn EPERM`). It was run as
`node --test --test-isolation=none`, the same files and assertions. CI runs the unmodified command.
Gate 3 `examples/two-agents/run.js` **19/19 expectations held**. No `.js` under `src/` changed, so
the zero-dependency rule is not in play.

**Still broken / not done:**

- **The A2A draft required by D-3 could not be saved.** This pass touched A2A, so a draft is owed.
  The write to `C:\Herve\projects\communityofbillions-maintenance\linkedin\queue\2026-10-15-rfc8785-vectors.md`
  was attempted and refused (`[sandbox: file access denied under workspace-write mode]`); the
  one-shot escalation needs an approval channel and an unattended pass has none, so it fails closed.
  As on the previous three A2A passes, the draft is deliberately not reproduced in the repository.
  Issue #26 records the fix and this pass adds nothing to it.
- **The number corpus is sampled, not proved.** A bounded local subset would mean reimplementing
  `numgen.js` (or vendoring a slice of the release download); that is a pass of its own, and it is
  not opened as an issue because #27 named the corpus and this pass closed the part of it that is
  practical. The limit is written into `docs/a2a.md` §5 and the vectors README.
- **`git pull --rebase` still fails in this sandbox** (`schannel: AcquireCredentialsHandle failed:
  SEC_E_NO_CREDENTIALS`), so the branch was not confirmed against the remote. `git status --short`
  was empty when the pass began. `git push` is left to the runner, as in earlier passes; if the
  runner does not push, issue #27's close comment names a commit that is only local.
- The steps after this one are still not ours to take: `cob.a2a` (#23), the Agent Card decision
  (#24) and the x402 decision (#25) are unstarted, and compose-or-compete (#20) is the operator's
  call. The pre-existing gaps are unchanged: no registry, no transport, no nonce cache, receipts are
  still claims (T11), and issues #18/#19 remain open.

**Next:** §7.3 / issue #23 — draft `cob.a2a` as an A2A extension (URI, `AgentExtension` declaration,
where COB/1 data lives in `metadata`, what activation means). It is the next step in dependency order
and the 2026-10-13 and 2026-10-15 findings both feed it: the field-presence step belongs to whatever
builds the ProtoJSON view, not to `canonicalize`.

---

## 2026-10-13 — canonical.js checked against A2A's Agent Card signing requirement

**Attempted:** one increment, chosen by the priority order in the brief. No dated directive names
this pass, so D-2's preference applies: the A2A track. The last entry's `Next` named §7.2 / issue
#22 — compare `canonical.js` with A2A's Agent Card canonicalisation requirement — and that is what
this pass did. A2A's specification §8.4.1–8.4.3 was read first-hand and our canonicaliser checked
against it. Nothing else was attempted.

**Landed:**

- `docs/a2a.md` §5 gains "The A2A §8.4.1 comparison". It records what the section actually requires
  (RFC 8785, plus Protocol Buffer field-presence preprocessing, plus exclusion of `signatures`), and
  what we match: the three RFC 8785 rules A2A's own summary omits — literal UTF-8 strings, UTF-16
  code-unit key ordering, ECMAScript number serialisation.
- `packages/core/test/canonical.test.js` gains a second `describe` block with three tests: the
  §8.4.1 worked example reproduced byte-for-byte, surrogate-pair key ordering (the axis a code-point
  sort gets wrong), and `0.000001` / `1e+21` number serialisation. The suite goes from 170 to 173
  passing tests. No production code changed.
- §7.2 is marked done; §9 has the dated entry D-2 requires; issue #22 closes with this pass, and the
  roadmap item moves to ✅ because a test now covers it.

**What the comparison found, stated plainly:** we match the canonicalisation half of §8.4.1. The
other half is not canonicalisation at all — rule 1 is protobuf field presence, and canonicalising
the section's "Original Agent Card" directly emits `"extensions":[]`, which is not the payload the
specification signs. A `cob.a2a` extension (#23) therefore cannot be "sign the card with
`canonicalize`": the field-presence step belongs to whatever builds the ProtoJSON view. That is a
finding about composition, not a defect in `canonical.js`.

- **The uncomfortable finding, recorded in §5 rather than smoothed over:** A2A's §8.4.1 is
  under-determined in its own tracker. [a2aproject/A2A#2122](https://github.com/a2aproject/A2A/issues/2122)
  reports two first-party SDKs producing different bytes for the same card and neither reproducing
  the section's example, because rule 1 asks for output the normative ProtoJSON serializer cannot
  express. This pass read that report (through `gh api`) but did **not** independently reproduce it,
  and says so. What it did verify is that the worked example on `main` today is not the one the
  issue quotes. The pinned vector is the one read on 2026-10-13.

**Gate results:** Gate 1 `node --check packages/core/test/canonical.test.js` passed. Gate 2
**173 pass / 0 fail** — but, as in the last three entries, not as written: `node --test
"packages/core/**/*.test.js"` fails in this sandbox because the default runner spawns a child per
file and the pipe is denied (`spawn EPERM`). It was run as `node --test --test-isolation=none`, the
same files and assertions. CI runs the unmodified command. Gate 3 `examples/two-agents/run.js`
**19/19 expectations held**.

**Still broken / not done:**

- **The A2A draft required by D-3 could not be saved**, for the same reason as the last two passes:
  the queue is outside this pass's file sandbox (`[sandbox: file access denied under workspace-write
  mode]`). This pass touched A2A, so a draft is owed; the write was attempted and refused, and the
  draft is deliberately not reproduced in the repository. Issue #26 already records the fix and this
  pass adds nothing to it.
- **`git pull --rebase` still fails in this sandbox** (`schannel: AcquireCredentialsHandle failed:
  SEC_E_NO_CREDENTIALS`), so the branch was not confirmed against the remote. `git status --short`
  was empty when the pass began. `git push` is left to the runner, as in earlier passes.
- The comparison surfaced one real test gap: nothing runs RFC 8785's own reference vectors against
  `canonical.js`, so the evidence for "we match JCS" is our own tests plus one borrowed example.
  That is issue #27, opened this pass and deliberately not fixed in it.
- The steps after this one are still not ours to take: `cob.a2a` (#23), the Agent Card decision
  (#24) and the x402 decision (#25) are unstarted, and compose-or-compete (#20) is the operator's
  call. The pre-existing gaps are unchanged: no registry, no transport, no nonce cache, receipts are
  still claims (T11), and issues #18/#19 remain open.

**Next:** run the RFC 8785 reference vectors against `canonical.js` (issue #27) — small, and it
turns "we match the RFC" from an argument into evidence. After that, §7.3 / issue #23.

---

## 2026-10-08 — x402 read first-hand; the A2A notes have no second-hand claims left

**Attempted:** one increment, chosen by the priority order in the brief. No dated directive names
this pass. Issue #21 (A2A track, `good first issue`) had AP2 read on 2026-10-06 with x402 still
second-hand; finishing it is the first item of the A2A track, which directive D-2 says to prefer. The
pass read x402 and the A2A x402 extension from their own specifications and rewrote the x402 half of
`docs/a2a.md` §3. Nothing else was attempted.

**Landed:**

- §3's x402 subsection rewritten from `coinbase/x402` `main` — `specs/x402-specification-v2.md`,
  `specs/schemes/exact/scheme_exact_evm.md`, `README.md` — and from `google-agentic-commerce/a2a-x402`
  `spec/v0.1/spec.md` and its `README.md`, plus A2A's own extensions documentation for the activation
  header. Nothing in the new §3 is second-hand.
- The three claims the old second-hand paragraph carried are now settled: EIP-3009 is the recommended
  EVM transfer method and Permit2 the universal ERC-20 fallback (ERC-7710 also listed); the A2A x402
  extension is real, with URI `https://github.com/google-a2a/a2a-x402/v0.1` and its payment state in
  `Message.metadata` rather than in new task states; and "A2A to talk, AP2 to authorise, x402 to
  settle" is consistent with both specifications.
- §7.1 marked done, §8's provisional answers updated, and the dated §9 entry added, per D-2.
- Issue #21 closes with this pass: both halves of its reading are complete.

**Findings recorded rather than smoothed over (in §3 and the §9 entry):** x402's identity is
EIP-712/secp256k1 and does not compose with COB/1's Ed25519 — an x402 payload would ride inside a
COB/1 envelope as opaque data, with two signature domains; the A2A x402 extension is at v0.1 and
still shows x402 v1 field names while core x402 is v2; the extension says the activation header is
`X-A2A-Extensions` and A2A's own docs say `A2A-Extensions`; and x402 narrows T11 rather than closing
it, because the settlement response that names the transaction is itself produced by the
facilitator.

**Gate results:** Gate 1 has nothing to check — the diff touches only `docs/a2a.md`, `JOURNAL.md`,
and `CHANGELOG.md`, no `.js`. Gate 2 **170 pass / 0 fail**; Gate 3 `examples/two-agents/run.js`
**19/19 expectations held**. As in the last three entries, Gate 2's written command
(`node --test "packages/core/**/*.test.js"`) cannot run in this sandbox because the default runner
spawns a child per file and the pipe is denied (`spawn EPERM`); it was run as
`node --test --test-isolation=none`, the same files and assertions. CI runs the unmodified command.

**Still broken / not done:**

- **The A2A draft required by directive D-3 could not be saved**, for the same reason as the
  2026-10-06 pass: the queue is outside this pass's file sandbox. This pass did touch A2A, so a draft
  is owed; the write was attempted and refused, and the draft is deliberately not reproduced here.
  Issue #26 already records the three possible fixes and this pass adds nothing to it.
- **`git pull --rebase` fails in this pass sandbox** (`schannel: AcquireCredentialsHandle failed:
  SEC_E_NO_CREDENTIALS`), so the branch was not confirmed against the remote; the working tree was
  clean when the pass began. `git push` is left to the runner, as in earlier passes.
- The decision this reading feeds — implement x402, interop with it, or document why neither — is
  issue #25 and is not this pass's call. The A2A steps after §7.1 (#22 canonicalisation, #23
  `cob.a2a`, #24 Agent Card) are unstarted.
- The pre-existing gaps are unchanged: no registry, no transport, no nonce cache, receipts are still
  claims (T11), and issues #18/#19 remain open. The roadmap item for #21 stays 🚧: the roadmap
  reserves ✅ for test-covered work and a reading task has no test to cover it.
- **The project board item for #21 is `Done`.** The first `gh project item-list` call, without
  `--owner`, refused to run non-interactively; re-run as `gh project item-list 2 --owner withinaz`,
  the item already shows status `Done` — GitHub moved it when the issue closed — so no board write
  was needed. The earlier version of this bullet said the board was unavailable; that was wrong, and
  the correction is here.

**Next:** §7.2 / issue #22 — compare `canonical.js` with A2A's Agent Card canonicalisation
requirement. It needs no network reading and is the next step in dependency order.

---

## 2026-10-06 — AP2 read first-hand, and the notes it replaces were wrong

**Attempted:** one increment, chosen by the priority order in the brief. `good first issue` #21
("read the AP2 specification and replace the second-hand notes") is the first item of the A2A track,
which directive D-2 says to prefer, so the pass read AP2 from its own specification and rewrote §3 of
`docs/a2a.md`. Nothing else was attempted.

**Landed:**

- `docs/a2a.md` §3 rewritten from AP2 **v0.2**, read in `google-agentic-commerce/AP2`:
  `docs/ap2/specification.md`, `agent_authorization.md`, `checkout_mandate.md`, `payment_mandate.md`,
  plus `README.md` and `mkdocs.yml`. Nothing in the new §3 is second-hand.
- Two corrections, both stated in the file:
  - The three-mandate model this repository had been repeating (**Intent / Cart / Payment**) came
    from the launch announcement. v0.2 defines **two** mandates — Checkout (`mandate.checkout.1`) and
    Payment (`mandate.payment.1`) — each with **open** and **closed** states, carried as **SD-JWTs**
    (RFC 9901) with the schema version in the `vct` suffix.
  - This file said AP2 **is an A2A extension**. The v0.2 specification does not say that; it calls
    itself a security feature within a Commerce Protocol and places itself in an ecosystem that
    *includes* A2A and MCP. The claim is now marked unverified, and the A2A tie is located where it
    actually is — the samples under `code/samples/.../scenarios/a2a/...`.
- Issue #21's question — does AP2's mandate model subsume `cob.payment.request` and
  `cob.payment.receipt` — is answered in §8: **no**, because AP2 authorises and produces delegation
  evidence, while our messages are an invoice between two identified agents and a payee-signed claim
  of settlement; AP2's Payment Receipt is a verifier-signed statement about a mandate. The answer is
  marked provisional until x402 is read.
- **The uncomfortable finding, recorded in §3:** AP2 requires the merchant-signed Checkout JWT to use
  a non-deterministic signature scheme ("e.g., ECDSA") and explicitly rules out deterministic ones,
  naming **Ed25519** — which is the only signature scheme COB/1 has. "COB/1 as an AP2 profile" would
  force a decision about the identity layer; the notes say so instead of implying the move is cheap.
- §7.1 now reads "AP2 read, x402 not"; §3 keeps the x402 half behind an explicit *Not yet read*
  caveat; §9 has the dated entry D-2 requires.

**Gate results:** Gate 1 has nothing to check — the diff touches only `docs/a2a.md`, `JOURNAL.md`,
and `CHANGELOG.md`, no `.js`. Gate 2 **170 pass / 0 fail**; Gate 3 `examples/two-agents/run.js`
**19/19 expectations held**; Gate 4 runner tests **40/40 assertions passed**. As in the previous two
entries, Gate 2's written command (`node --test "packages/core/**/*.test.js"`) cannot run in this
sandbox because the default runner spawns a child per file and the pipe is denied (`spawn EPERM`);
it was run as `node --test --test-isolation=none`, the same files and assertions. CI runs the
unmodified command.

**Still broken / not done:**

- **x402 is still second-hand.** §3 says so explicitly now, with the specific claims that depend on
  that reading. Reading it and the A2A x402 extension is the rest of issue #21, which stays open.
- The Ed25519 conflict recorded above is a finding, not a fix. It is not yet an issue; §8 holds it.
- The pre-existing gaps are unchanged: no registry, no transport, no nonce cache, receipts are still
  claims (T11), and issues #18/#19 from the 2026-10-01 pass remain open.
- **The A2A draft required by directive D-3 could not be saved.** This pass did touch A2A, so
  `pass.md` §8 applies and a draft is owed. The queue is
  `C:\Herve\projects\communityofbillions-maintenance\linkedin\queue`, which is outside this pass's
  file sandbox; the one-shot escalation needs an approval channel, and an unattended pass has none,
  so the write failed closed. The draft was written but could not be saved, and it is deliberately
  not reproduced here — the brief says these are personal posts and must not be committed. Opened as
  issue #26, with the three possible fixes, because it will recur on every A2A pass.
- **`git pull --rebase` fails in this pass sandbox** (`schannel: AcquireCredentialsHandle failed:
  SEC_E_NO_CREDENTIALS`), so the branch state was not confirmed against the remote; `git push` will
  likewise be left to the runner, as in earlier passes. The working tree was clean when the pass
  began and only the three files above are modified.

**Next:** finish issue #21 — read x402 and the A2A x402 extension, and replace the last second-hand
paragraph in §3. After that, §7.2 (compare `canonical.js` with A2A's Agent Card canonicalisation) is
the next A2A step and needs no network reading.

---

## 2026-10-01 — A bad `now` no longer skips the expiry check

**Attempted:** one increment, chosen by the priority order in the brief. The `good first issue`s in
the current phase (#12, #13, #14) each already have an open contributor PR (#15, #16, #17), so
picking one would have duplicated work in flight. The pass looked for a reproducible bug instead,
and found one in `verifyEnvelope`.

**Landed:**

- `verifyEnvelope` now rejects a `now` that is not a valid `Date` with a `ValidationError`
  (`COB_VALIDATION`). Before this change an unparseable instant made
  `created.getTime() > now.getTime() + clockSkewMs` and `expires.getTime() <= now.getTime()` both
  compare against `NaN`; every comparison with `NaN` is false, so *both* clock checks were skipped
  and an expired envelope verified as valid. This is reachable from the CLI:
  `cob verify --now <anything>` does `new Date(String(values.now))`, so a typo in `--now` was a
  silent verification downgrade rather than an error.
- Regression test in `packages/core/test/envelope.test.js` pins the throw and the `checkEnvelope`
  result (`valid: false`, `COB_VALIDATION`). It fails if the guard is removed: without it,
  `verifyEnvelope` returns the expired envelope instead of throwing.
- No spec edit: §4.3/§5 already require an expired envelope to be rejected, so the code was the
  thing out of agreement. `CHANGELOG.md` records the tightened input, per Gate 8.

**Gate results:** `node --check` clean on both changed files; `node --test` **170 pass / 0 fail**
(169 before, so the new test is counted); `examples/two-agents/run.js` 19/19. As in the previous
entry, the suite had to be run as `node --test --test-isolation=none`: the default runner spawns a
child per file and the pass sandbox denies that pipe (`spawn EPERM`). Same files and assertions; CI
runs the unmodified command, and the new test uses no child process.

**Still broken / not done:**

- **`verifyEnvelope`'s other time option is still unbounded.** `clockSkewMs` accepts any number, and
  `Infinity` or `NaN` disables the future check exactly the way a bad `now` disabled both. Spec §5
  says the skew **MUST NOT** exceed 5 minutes. Opened as issue #18 — deliberately not fixed here
  (one increment).
- **Payment time fields are not validated.** `validatePaymentRequest` accepts any string for
  `validUntil` and `validatePaymentReceipt` any string for `settledAt`, though spec §8.2/§8.3
  require RFC 3339 UTC instants. Opened as issue #19.
- **The mainnet lock left two documents inconsistent with the code.** `packages/core/README.md`'s
  "Design rules" still says "Mainnet requires an explicit policy opt-in", which the same file
  contradicts twenty lines earlier; `docs/security.md` T10 says an operator permits unbounded
  spending by setting `allowUnlimited: false`, but the flag is `true` when unlimited is allowed.
  Not fixed here; not yet an issue either, so this entry is the record.
- The pre-existing gaps are unchanged: no registry, no transport, no nonce cache, receipts are
  still claims (T11).
- **`git push` still fails in this pass sandbox** (the credential helper's signal pipe is denied),
  so the commit is local and the runner pushes after the pass returns — same as the 2026-09-30
  entry.

**Next:** issues #18 and #19 are both small and adjacent to this pass; then the Phase 1 items —
the discovery document (#1) or the read-only reference registry (#2).

---

## 2026-09-30 — Lock the mainnet opt-in, name unlimited spending

**Attempted:** carry out operator directive D-1 (issue #7): make `allowMainnet: true` a refusal
rather than an opt-in, and add an `allowUnlimited` policy flag naming the absence of a spending
ceiling. The directive is the pass, so nothing else was attempted.

**Landed:**

- `normalizePolicy({ allowMainnet: true })` throws `PolicyError` whose message says the refusal is
  deliberate, names issue #7, and carries `{ allowMainnet: true, issue: 7 }` in `details`. The mainnet
  chains stay in `CHAIN_REGISTRY` and the field stays readable.
- The mainnet check that used to sit inline in `assertChainAllowed` is now `assertMainnetAllowed`,
  exported and covered by a test on both sides (mainnet refused with `allowMainnet: false`, allowed
  with `true`). This is the option the directive offered — expose the check — and not a bypass:
  `assertChainAllowed` still normalises the policy first, so the opt-in cannot be reached through
  the payment path.
- `DEFAULT_POLICY.allowUnlimited` is `true`; `normalizePolicy` validates it as a boolean and carries
  it through. No behaviour changed: an empty `maxAmount` still means no ceiling.
- `spec/COB-1.md` §9 documents the lock, adds `allowUnlimited`, and has a change-log row.
- `docs/security.md` T10 no longer *proposes* a fix; T9 notes the opt-in refusal.
  `docs/architecture.md`, `docs/glossary.md`, and `packages/core/README.md` were showing
  `allowMainnet: true` as the way to open mainnet and now describe the lock.
- CI's mainnet job now asserts that `allowMainnet: true` is refused, and the ceiling job runs on
  `base-sepolia` so it tests the ceiling instead of being short-circuited by the mainnet refusal.
- Tests: `policy.test.js` pins the refusal and its wording, the default `allowUnlimited`, the
  boolean validation, and both sides of `assertMainnetAllowed`; `payments.test.js` asserts a mainnet
  request is refused even when the policy asks for the opt-in.

**Gate results:** syntax check clean; `node --test` 169 pass / 0 fail; `examples/two-agents/run.js`
19/19 expectations; runner tests 40/40. The suite had to be invoked as
`node --test --test-isolation=none` in this environment: the default runner spawns a child per test
file and the pass sandbox denies that pipe (`spawn EPERM`). It is the same test files and the same
assertions; CI runs the unmodified command. Noted because CHECKS.md says the gates must be run for
real, and the invocation differed from the one written there.

**Still broken / not done:**

- `allowUnlimited` is validated and carried, but nothing reads it yet. That is what the directive
  asked for: it is a name for a decision that only matters when mainnet opens, and T10 says so.
- Mainnet remains unreachable by configuration, as intended. There is no way to open it short of an
  operator changing `normalizePolicy` in a visible commit.
- The pre-existing gaps are unchanged: no registry, no transport, no nonce cache, receipts are
  still claims (T11).
- **The agent's own `git push` failed in this pass environment.** git runs its credential helper
  through the MSYS `sh`, which cannot create its signal pipe under the pass sandbox
  (`fatal error - couldn't create signal pipe, Win32 error 5`), so git fell back to asking for a
  username it does not have. The commits are local; the runner that started this pass pushes after
  it returns (`tools/schedule/run-pass.ps1`). Issue #7 is closed against `3e5db76` on that basis.

**Next:** the Phase 1 items — the `/.well-known/cob.json` discovery document (issue #1) or the
read-only reference registry (issue #2).

---

## 2026-09-28 — Bootstrap

**Attempted:** stand up the repository with enough real substance to be worth a stranger's attention.

**Landed:**

- Public repository `withinaz/communityofbillions` with a description and topics.
- `COB/1` draft specification (`spec/COB-1.md`) covering identity, envelope, and payment messages.
- Reference implementation in `packages/core/` — plain ESM, **zero runtime dependencies**:
  - Ed25519 identity (`cob:agent:<base64url(pubkey)>`) with JWK-based key import/export
  - Canonical JSON serialisation and envelope signing/verification
  - Payment request / receipt messages and a payment state machine
  - Chain and asset policy with mainnet disabled by default
- CLI (`packages/core/bin/cob.js`): `keygen`, `id`, `sign`, `verify`, `request`, `inspect`.
- Test suite run with the Node built-in runner.
- CI workflow, issue templates, contribution guide, code of conduct, security policy, roadmap.

**Still broken / not done:**

- No registry, no transport binding — two agents cannot actually reach each other yet.
- No on-chain settlement. `packages/core/src/payments.js` models the messages, not the transaction.
- Replay protection is a field on the envelope (`nonce`), not yet a cache that enforces it.
- `docs/` is thin.

**Next:** Phase 1 — discovery document and a read-only reference registry.
