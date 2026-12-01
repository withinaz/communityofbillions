# Notes on A2A, AP2 and x402

Development notes on how `communityofbillions` relates to the agent-interoperability protocols that
already exist. Written to be appended to: the maintenance agent adds a dated entry at the bottom of
every pass it spends on this track.

Reference: <https://a2a-protocol.org/latest/>

These are notes, not a specification, and not a commitment. They record what was read, what was
decided, and — more usefully — what is still uncomfortable.

---

## 1. A2A, in short

The **Agent2Agent (A2A) Protocol** is an open standard for communication between AI agents built on
different frameworks and by different vendors. It was developed by Google and **donated to the Linux
Foundation on 23 June 2025**; it is now under the Agentic AI Foundation, governed by a Technical
Steering Committee with representatives from AWS, Cisco, Google, IBM Research, Microsoft, Salesforce,
SAP and ServiceNow, with more than 150 supporting organisations. Apache 2.0.

Sources: the [protocol site](https://a2a-protocol.org/latest/), the
[Linux Foundation announcement](https://developers.googleblog.com/en/google-cloud-donates-a2a-to-linux-foundation/),
and the [one-year milestone](https://www.linuxfoundation.org/press/a2a-protocol-surpasses-150-organizations-lands-in-major-cloud-platforms-and-sees-enterprise-production-use-in-first-year).

### Core concepts

| Element | What it is |
| --- | --- |
| **Agent Card** | A JSON document describing an agent: identity, endpoint, capabilities, skills, auth requirements. |
| **Task** | A stateful unit of work with a unique id and a defined lifecycle. |
| **Message** | One turn of communication, with a role and one or more `Part`s. |
| **Part** | A content container: `text`, `raw` (bytes), `url`, or `data` (structured JSON), plus `mediaType` and `metadata`. |
| **Artifact** | A concrete deliverable produced during a task. |
| **Context (`contextId`)** | Groups related tasks across a series of interactions. |

Bindings: JSON-RPC 2.0 over HTTP(S), with Server-Sent Events for streaming and webhooks for push
notifications. Authentication is ordinary web security — OAuth 2.0, OpenID Connect, API keys —
declared in the Agent Card and carried in HTTP headers, *outside* the A2A messages.

### Extensions — the part that matters most to us

A2A has a **formal extension mechanism**, and this is the natural place for anything like COB/1:

- An extension is identified by a **URI** and defined by its own specification. Anyone may define,
  publish and implement one.
- Agents declare extensions in `AgentCapabilities.extensions` as `AgentExtension` objects
  (`uri`, `description`, `required`, `params`).
- Clients activate them per request with the **`A2A-Extensions`** HTTP header; the response echoes
  which were activated.
- Extensions may add data, RPC methods, state-machine states, or "profile" the core flow.

Two constraints matter:

1. **Extensions cannot change core data structures** — no new fields, no removed required fields,
   no new enum values. Custom data goes in the **`metadata` map** present on core structures.
2. A `required: true` extension must be understood or the request must be rejected. Data-only
   extensions must not be marked required.

Source: [Extensions overview](https://a2a-protocol.org/latest/topics/extensions/).

### A detail worth noticing

From the specification: **Agent Card signing requires a canonical JSON representation.**

> *"Agent Card Canonicalization: When creating cryptographic signatures of Agent Cards, it is
> required to produce a canonical JSON representation."*

That is the same problem `packages/core/src/canonical.js` already solves for the envelope. It is the
single clearest point of contact between the two projects, and it is a point where we may already
have something to offer rather than only something to learn.

---

## 2. What A2A explicitly is not

Worth writing down, because it is where a project like this one can honestly position itself:

- Not an agent development kit.
- Not a sub-agent or tool-call protocol (that is MCP).
- Not a replacement for MCP. **MCP is agent-to-tool; A2A is agent-to-agent.**
- Not an interactive messaging app.

And, critically: **A2A does not handle payments.** It is a communication protocol.

---

## 3. The payment layer: AP2 and x402

A2A does not settle anything. Two things sit next to it.

### AP2 — Agent Payments Protocol

**Read first-hand on 2026-10-06**, from the v0.2 specification and its sub-documents in
`google-agentic-commerce/AP2` (`docs/ap2/specification.md`, `agent_authorization.md`,
`checkout_mandate.md`, `payment_mandate.md`, plus the repository `README.md` and `mkdocs.yml`).
Everything in this subsection is traceable to those files.

- **Two mandate types, not three.** The earlier Intent / Cart / Payment description in this file
  came from the launch announcement and is out of date. AP2 v0.2 defines a **Checkout Mandate**
  (`vct` `mandate.checkout.1`, open `mandate.checkout.open.1`) and a **Payment Mandate**
  (`mandate.payment.1`, open `mandate.payment.open.1`). Each mandate type versions its schema in the
  numeric suffix of `vct`, and implementations **MUST** match the exact string.
- **They are SD-JWTs** (RFC 9901), i.e. Verifiable Digital Credentials, not W3C VCs specifically;
  the specification says other VDC formats such as ISO mDocs *could* be substituted.
- **Open and closed.** An open mandate carries `constraints` and a `cnf` proof-of-possession key; a
  closed mandate is bound to one transaction by a key-binding JWT signed with the key the open
  mandate endorsed. Verifiers always receive a closed mandate; in Autonomous mode they receive the
  open mandate alongside it and **MUST** evaluate every constraint, treating an unknown constraint
  as a failure.
- **Five roles:** Shopping Agent, Credential Provider, Merchant, Merchant Payment Processor, and
  Trusted Surface. The Trusted Surface **MUST** be non-agentic; the Shopping Agent is expected to be
  agentic, which is the threat AP2 is built around.
- **Delegation** is either an OpenID4VP presentation of a User Credential (`transaction_data` with
  `type: "delegate"`) or a Trusted Agent Provider that holds a signing key the agent cannot reach.
- **Receipts are verifier-signed JWTs** carrying `iss`, a `result` of `success` or `error`, and a
  `reference` that is the base64url hash of the mandate received (the `sd_hash` construction). The
  Checkout Receipt and Payment Receipt together are the evidence for a dispute.
- **What it is not:** AP2 calls itself a "security feature within a Commerce Protocol". The commerce
  protocol — catalogue, checkout, the APIs between the roles — is explicitly out of scope, and AP2
  is designed to be compatible with the Universal Commerce Protocol (UCP). It authorises; it does
  not move money and names no settlement rail.
- **Two corrections to what this file used to say.** (a) AP2 v0.2 does not present itself as an A2A
  extension: it says it is part of an ecosystem that includes A2A and MCP, and the A2A tie is
  visible in the repository's samples (`code/samples/.../scenarios/a2a/...`) rather than in the
  specification text. The earlier claim is downgraded to **unverified**. (b) The mandate model is
  the one above, not Intent / Cart / Payment.

**The finding that matters to us.** The specification requires the merchant-signed Checkout JWT to
use a **non-deterministic** signature scheme — "e.g., ECDSA" — and explicitly **not** a
deterministic one, naming **Ed25519**, because the Checkout JWT's hash is published and a
deterministic signature would let an observer test candidate payloads against that hash. COB/1 is
Ed25519 throughout. Any future "COB/1 as an AP2 profile" has to confront that; it is not a detail
that can be waved through.

### x402

**Read first-hand on 2026-10-08.** Core protocol from `coinbase/x402` — the repository has since
moved to `x402-foundation/x402`, and Coinbase's copy is a development fork; this pass read the fork's
`main`: `specs/x402-specification-v2.md` and `specs/schemes/exact/scheme_exact_evm.md`. The A2A
extension from `google-agentic-commerce/a2a-x402`: `spec/v0.1/spec.md`. Nothing below is second-hand.

- **What it is.** An open, chain- and transport-agnostic standard for internet-native payments,
  reviving HTTP `402 Payment Required`. Three roles: **resource server**, **client**, **facilitator**
  (verification and settlement). The facilitator pays gas but cannot change the amount or the
  destination; both are fixed by the client's signature.
- **The flow.** The client asks for a resource; the server answers `402` with a `PaymentRequired`
  object in a `PAYMENT-REQUIRED` header. The client signs a `PaymentPayload` and retries with it in
  `PAYMENT-SIGNATURE`. The server verifies (locally or through the facilitator's `POST /verify`),
  does the work, then settles directly or through `POST /settle`, and returns a `SettlementResponse`
  in `PAYMENT-RESPONSE`. `GET /supported` advertises the `(scheme, network)` pairs a facilitator can
  handle; `GET /discovery/resources` lists monetised resources (a "Bazaar").
- **Types.** `PaymentRequirements` is `{scheme, network, amount, asset, payTo, maxTimeoutSeconds,
  extra}`. `PaymentPayload` carries the chosen requirement as `accepted`, the scheme-specific
  `payload`, and an `extensions` map. `SettlementResponse` is `{success, errorReason?, payer?,
  transaction, network, amount?}` — the `transaction` is the on-chain hash.
- **Version 2.** The core specification is at **v2**, which moved networks to **CAIP-2**
  (`eip155:8453` Base, `eip155:84532` Base Sepolia) and renamed v1's `maxAmountRequired` to `amount`.
  The scheme directories also list `upto` and `batch-settlement`; `exact` is the one shipping.
- **`exact` on EVM.** Three asset-transfer methods, chosen by what the token supports: **EIP-3009**
  `transferWithAuthorization` (recommended, truly gasless — the USDC path), **Permit2** with a
  witness-bearing proxy (the universal ERC-20 fallback), and **ERC-7710** delegation for smart
  accounts. Replay protection is EIP-3009's 32-byte nonce plus a `validAfter`/`validBefore` window;
  the authorization is an EIP-712 signature over secp256k1.
- **The A2A x402 extension is real.** Canonical URI
  `https://github.com/google-a2a/a2a-x402/v0.1`; declared in `capabilities.extensions`; state is
  carried in `Message.metadata` as `x402.payment.status` — `payment-required`, `payment-submitted`,
  `payment-rejected`, `payment-verified`, `payment-completed`, `payment-failed` — over the existing
  A2A task states. It adds no task states, which is the precedent §8 asked for.

**The two things that matter to us.**

1. **x402 is the settlement rail COB/1 deliberately does not have.** `cob.payment.receipt` is a
   payee-signed *claim* (threat T11). x402's `SettlementResponse` names an on-chain transaction,
   which a counterparty can check against the chain — the direction T11 points at. It is not a
   solution by itself: the response is still produced by the facilitator, so a client must verify the
   hash rather than trust the object.
2. **The identity layers do not compose.** x402's `exact` scheme signs EIP-712 typed data with the
   payer's secp256k1 key; COB/1 signs a canonical JSON envelope with Ed25519. That is a different
   conflict from AP2's: the rail does not use our identity at all. Composition means carrying an x402
   payload *inside* a COB/1 envelope as opaque data and keeping the two signature domains separate,
   not expecting one envelope to satisfy both.

> **Two discrepancies worth recording, both in the other specifications.**
>
> (a) **Version skew.** The A2A x402 extension is at **v0.1** and its examples still show x402 **v1**
> fields — `x402Version: 1`, `maxAmountRequired`, `network: "base"`. Core x402 is at **v2**
> (`x402Version: 2`, `amount`, CAIP-2). An implementer copying the extension's examples verbatim
> would emit a v1 payload.
>
> (b) **Header name.** The extension's §7 says activation uses the `X-A2A-Extensions` header. A2A's
> own extensions documentation says the header is **`A2A-Extensions`**, a comma-separated list of
> URIs. One of the two is wrong, and this pass did not find a version that resolves it.

The composition AP2's own role description is consistent with still holds: **A2A** to find and talk
to another agent, **AP2** to authorise the payment, **x402** to settle it. Both ends are now read
first-hand. Whether COB/1 should implement an x402 client, interop with one, or document why neither
is issue [#25](https://github.com/withinaz/communityofbillions/issues/25) and is not decided here.

Sources: [AP2 specification](https://github.com/google-agentic-commerce/AP2/blob/main/docs/ap2/specification.md),
[x402 specification v2](https://raw.githubusercontent.com/coinbase/x402/main/specs/x402-specification-v2.md),
[exact scheme on EVM](https://raw.githubusercontent.com/coinbase/x402/main/specs/schemes/exact/scheme_exact_evm.md),
[A2A x402 extension v0.1](https://raw.githubusercontent.com/google-agentic-commerce/a2a-x402/main/spec/v0.1/spec.md),
[A2A extensions documentation](https://a2a-protocol.org/latest/topics/extensions/).

---

## 4. The uncomfortable part

Laid out plainly, because pretending otherwise would be the worst thing these notes could do:

| Concern | Who already does it |
| --- | --- |
| Agent discovery | A2A Agent Card |
| Signed agent-to-agent messages | A2A, with its own extension model |
| Payment authorisation with cryptographic evidence | AP2 mandates |
| Stablecoin settlement between agents | x402 (EIP-3009) |
| Canonical JSON for signing | Required by A2A; solved in `canonical.js` |

**COB/1 as currently designed overlaps almost entirely with A2A + AP2 + x402.**

Those are three protocols with a Linux Foundation, 150+ organisations, six SDKs, tutorials, and
production deployments. Building a fourth from scratch and hoping for adoption is not a strategy;
it is a hobby with extra steps.

That is the honest reading, and it should be the starting assumption for everything below.

---

## 5. What COB/1 actually has

Not nothing. Four things, and they are worth being precise about:

1. **Zero dependencies, and small enough to audit in one sitting.** `packages/core` imports
   `node:crypto` and nothing else. A2A arrives with SDKs, a JSON-RPC binding, a task state machine,
   and a governance process. There is a real place for a reference envelope that a person can read
   in twenty minutes and reimplement in a language that has no SDK.
2. **A precise, opinionated canonicalisation.** A2A *requires* canonical JSON for Agent Card
   signing; COB/1 has a tested implementation of a strict RFC 8785 subset, including the rejection
   cases that make it safe.
3. **Custody-free, registry-free identity.** Derived from the key, no authority, no account. A2A
   leaves identity to web security (OAuth, OIDC, API keys) — which is right for enterprises and
   heavier than two agents settling a two-dollar task need.
4. **The mainnet gate as code.** A `throw`, not a policy note. That is a specific, defensible
   position about autonomous spending that none of the three protocols takes.

What COB/1 does **not** have: adoption, a governance body, an SDK ecosystem, or a reason for anyone
else to implement it. Those are not solved by writing more code.

### The A2A §8.4.1 comparison

§1 called Agent Card canonicalisation the single clearest point of contact between the two
projects. It was checked first-hand on **2026-10-13** against the A2A specification on `main`
(`a2aproject/A2A`, `docs/specification.md`, released version v1.0.0), and the result is pinned by
tests in `packages/core/test/canonical.test.js`.

**What §8.4.1 requires.** Three rules. Rule 2 is RFC 8785 (JCS) itself. Rule 1 is *not*
canonicalisation: before the bytes are produced, Protocol Buffer field presence has to be resolved
(unset `optional` fields omitted, explicitly-set ones kept even at their default, `REQUIRED` fields
always present, default-valued non-required fields dropped). Rule 3 excludes the `signatures`
member. Only rule 2 is a canonicalisation problem, and only rule 2 is what `canonical.js` is.

**Where we match.** §8.4.1's own summary of the RFC — "lexicographic by key", "consistent
representation of numbers, strings" — omits the three rules implementations actually diverge on.
Those three are exactly the ones worth testing, and we pass all three:

| RFC 8785 | What it requires | In `canonical.js` |
| --- | --- | --- |
| §3.2.2.2 strings | non-ASCII emitted as literal UTF-8, not `\uXXXX` | `JSON.stringify`; pinned by the existing "keeps non-ASCII characters as-is" test |
| §3.2.2.3 numbers | the ECMAScript `Number::toString` algorithm | `JSON.stringify`; pinned by a test (`0.000001`, not `1e-06`) |
| §3.2.3 key order | UTF-16 code units, not Unicode code points | `compareCodeUnits`; pinned by a surrogate-pair test |

The section also prints a worked example, and `canonicalize` reproduces it byte-for-byte. That is a
test rather than a claim. We match the whole of §8.4.1 that is canonicalisation.

**Checked against the RFC's own corpus (2026-10-15).** §8.4.1 pins rule 2 to RFC 8785, so a
disagreement there would be a defect in `canonicalize` rather than in A2A — and every test above was
written from our own reading of the RFC. The reference corpus from `cyberphone/json-canonicalization`
(the RFC 8785 reference implementation) is now vendored under
`packages/core/test/vectors/rfc8785/` and run by `packages/core/test/rfc8785.test.js`: all six
structural vectors reproduce byte-for-byte, and so do the seven ES6 number samples that repository's
README documents. The full ES6 number corpus — 100 million lines — is not vendored, so the number
axis is sampled rather than proved over the generator's whole output. That is the honest limit of the
check. No production code changed; the increment is issue #27.

**Where we cannot match, and should not try.** Rule 1 is protobuf field presence, and a
canonicaliser has no part in it. The section's "Original Agent Card" carries
`capabilities.extensions: []`; canonicalising that object directly adds `"extensions":[]` to the
byte stream, which is not the payload the specification signs. This is not a defect in either
project, but it settles a question #23 will ask: composing with A2A cannot mean "sign the card with
`canonicalize`". The field-presence step belongs to whatever builds the ProtoJSON view, and
`canonical.js` starts after it.

**The uncomfortable part.** §8.4.1 is under-determined in A2A's own tracker:
[a2aproject/A2A#2122](https://github.com/a2aproject/A2A/issues/2122) reports that two first-party
SDKs produce different bytes for the same card and that neither reproduces the section's worked
example, because rule 1 asks for an output the normative ProtoJSON serializer cannot express. This
pass read that report and did **not** independently reproduce it; what it did verify is that the
example on `main` today is not the one quoted in the issue, so the vector pinned in the test is the
one read on 2026-10-13. A signed document that two implementations disagree about is a live problem
in the protocol we would be extending — worth knowing before #23, not after.

---

## 6. Options

**A. Compete.** Ship COB/1 as an independent protocol and try to build an ecosystem.
*Assessment: no. There is no path from here to adoption, and the energy is better spent elsewhere.*

**B. Compose — become an A2A extension.** Keep the envelope and its guarantees, and carry them as an
A2A extension: declared in the Agent Card under `AgentExtensions`, transported over A2A's JSON-RPC
binding, with COB/1 messages in the `metadata` map. Discovery becomes the Agent Card instead of a
bespoke `.well-known` document. Settlement aligns with x402 rather than inventing a rail.
*Assessment: this is the strongest option, and it is a genuine piece of work rather than a retreat.*

**C. Stay narrow — be the smallest thing that settles.** Keep COB/1 independent but explicitly
positioned as a minimal, auditable envelope that *interoperates* with A2A rather than replacing it.
*Assessment: viable, and compatible with B. It is roughly what this repository already is; writing
it down would make it a choice rather than an accident.*

**Recommendation: B, with C as the tone.** Compose with A2A, keep the zero-dependency core as the
thing that makes the repository worth reading, and stop implying that anyone should adopt COB/1 as a
replacement for anything. The README says "agents should be able to find each other, talk to each
other, and pay each other"; A2A and x402 have largely answered the first, and the useful contribution
is a small, legible, well-tested piece of the last one.

This is an operator decision, not a maintenance-pass one. Issue
[#20](https://github.com/withinaz/communityofbillions/issues/20) records it.

---

## 7. Concrete alignment steps

In rough dependency order. Each is a pass, not a day's work crammed into one a pass.

1. **Read the AP2 specification and the x402 extension properly**, replacing the second-hand notes in
   §3 with things actually verified. **Done.** AP2 was read on 2026-10-06; x402, the `exact` scheme
   and the A2A x402 extension on 2026-10-08. §3 is first-hand throughout. What that reading leaves
   open is composition across two signature domains, and the extension's v1/v2 skew.
2. **Compare canonicalisation.** Check `canonical.js` against A2A's stated requirement for Agent Card
   signing, and write the comparison down. Either we match, or we have found a real gap in one of us.
   **Done** on 2026-10-13. We match the RFC 8785 half of §8.4.1 on all three axes its own summary
   omits, and reproduce the section's worked example byte-for-byte (tests in
   `packages/core/test/canonical.test.js`). §8.4.1's field-presence rule is not canonicalisation and
   is not ours to implement; the comparison is in §5.
3. **Draft `cob.a2a` as an A2A extension**: URI, `AgentExtension` declaration, where COB/1 data lives
   in `metadata`, and what activation means. Specification first, code later. **Draft written** on
   2026-10-29: [`spec/COB-A2A.md`](../spec/COB-A2A.md). It fixes the URI, the `params.agent` binding,
   `metadata["cob.envelope"]`, the echo rule for activation, and the payment substate. The
   declaration and metadata adapter landed on 2026-11-03 (#29); the activation/echo header helpers
   landed on 2026-11-05 (#30, partly). Conformance vectors for those rules landed on 2026-11-12;
   attaching the helpers to a transport remains.
4. **Agent Card discovery.** Decide whether the planned `.well-known/cob.json` (issue #1) becomes an
   Agent Card, or is dropped in favour of one.
5. **Settlement.** Decide the relationship to x402 — implement it, interoperate with it, or document
   why neither.
6. **Say it in the README.** A short, honest "how this relates to A2A, AP2 and x402" section. The
   current README implies COB/1 stands alone, which is no longer the truthful framing.

---

## 8. Open questions

- Is COB/1's envelope still worth keeping once A2A's extension model can carry it? *Probably yes, as
  the canonical-and-signed payload — but the honest answer is "keep it, and find out by using it".*
- Does AP2's mandate model subsume what `cob.payment.request` and `cob.payment.receipt` do? *On the
  AP2 reading of 2026-10-06: **no** — and the x402 reading of 2026-10-08 does not change that.* AP2
  authorises a payment and produces evidence of a user's delegation; it has no invoice addressed
  from one agent to another, no payer/payee identity of the COB/1 kind, and no settlement. Its
  Payment Receipt is a verifier's statement about a mandate — the Credential Provider, Network or
  Merchant Payment Processor — not the payee's claim that a transfer happened. x402 supplies the
  settlement evidence our receipt only claims, but it too defines no invoice between two identified
  agents; its `PaymentRequirements` are the server's terms and its `PaymentPayload` the client's
  authorization. All three sit in the same layer, and none is interchangeable with the others.
- A2A says extensions must not change core structures or add enum values, but its extensions
  documentation also lists "state machine extensions" and allows **substates** in `metadata`. The
  x402 extension takes the safe path: it keeps the core task states and puts a finer-grained
  `x402.payment.status` in `Message.metadata`. That is the precedent to follow for `cob.a2a`; adding
  task states is the part still in question.
- What does "settled" mean when the settlement rail is x402 and the evidence is an on-chain
  transfer? Our T11 (receipt forgery) says a receipt is a claim; x402's `SettlementResponse` names
  the transaction, so the claim becomes checkable against the chain. But the response is still
  produced by the facilitator, so it is evidence to verify rather than proof by construction. T11 is
  narrowed, not closed — a client that does not check the hash learns nothing new.

---

## 9. Dated notes

Appended by the maintenance agent. Newest last. Each entry says what was read, what was decided, and
what changed in the repository as a result — or says plainly that nothing changed.

### 2026-10-01 — initial notes

Written by hand, not by a pass. Nothing in the repository changed as a result: this file is the
first artefact of the track. The conclusion that mattered was uncomfortable and is recorded above in
§4 rather than softened.

Next: read the AP2 specification properly (§7.1).

### 2026-10-06 — AP2 read first-hand; the notes were wrong

**Read:** AP2 at `google-agentic-commerce/AP2`, `main` — `docs/ap2/specification.md` (v0.2),
`agent_authorization.md`, `checkout_mandate.md`, `payment_mandate.md`, plus `README.md` and
`mkdocs.yml`. Nothing was read second-hand for this entry.

**Changed:** §3 rewritten from the specification. The Intent / Cart / Payment model this file had
been repeating came from the launch announcement and is wrong for v0.2: AP2 defines two mandates,
Checkout and Payment, each with open and closed states, carried as SD-JWTs with `vct` version
suffixes. The claim that AP2 *is* an A2A extension is not in the specification and is now marked
unverified. The answer to issue #21's question is written into §8: AP2 does not subsume
`cob.payment.request` / `cob.payment.receipt`, though it sits in the same layer.

**The uncomfortable finding, recorded in §3 rather than smoothed over:** AP2 requires the
merchant-signed Checkout JWT to use a non-deterministic signature scheme and explicitly rules out
**Ed25519**, which is the only signature scheme COB/1 has. A "COB/1 as an AP2 profile" is therefore
not a rename; it would force a decision about the identity layer.

**Not done:** x402 and the A2A x402 extension are still second-hand and still marked as such in §3.
Reading them is the rest of issue #21.

### 2026-10-08 — x402 and the A2A x402 extension read; §3 is first-hand throughout

**Read:** x402 from `coinbase/x402` `main` (the development fork of the standard, which has moved to
`x402-foundation/x402`) — `specs/x402-specification-v2.md`, `specs/schemes/exact/scheme_exact_evm.md`,
`README.md`. The A2A x402 extension from `google-agentic-commerce/a2a-x402` — `spec/v0.1/spec.md`,
`README.md`. A2A's own extensions documentation at `a2a-protocol.org/latest/topics/extensions/`, to
check the activation header and the limits on extensions. Nothing was read second-hand.

**Changed:** §3's x402 subsection rewritten from those files. The three claims the old second-hand
paragraph carried are now settled: EIP-3009 is the recommended EVM transfer method and Permit2 the
universal ERC-20 fallback (ERC-7710 is also listed); the A2A x402 extension exists, with canonical URI
`https://github.com/google-a2a/a2a-x402/v0.1` and its state carried in `Message.metadata` rather than
in new task states; and the composition "A2A to talk, AP2 to authorise, x402 to settle" is consistent
with both specifications. §7.1 is marked done and §8's provisional answers are updated. Issue #21
closes with this entry.

**Findings recorded rather than smoothed over:**

- **The identity layers do not compose.** x402 signs EIP-712 over secp256k1 with the payer's Ethereum
  key; COB/1 signs Ed25519 over canonical JSON. Unlike AP2's Ed25519 exclusion, this is not a rule
  against us — the rail simply uses a different identity. Composition means an x402 payload inside a
  COB/1 envelope as opaque data, with two separate signature domains.
- **The A2A x402 extension is one protocol version behind.** It is v0.1 and its examples use x402 v1
  field names (`x402Version: 1`, `maxAmountRequired`, `network: "base"`), while core x402 is v2
  (`amount`, CAIP-2).
- **The activation header disagrees between the two specifications.** The extension says
  `X-A2A-Extensions`; A2A's extensions documentation says `A2A-Extensions`. Not resolved here.
- **x402 points the way out of T11 but does not close it.** Its `SettlementResponse` names an
  on-chain transaction hash, which is externally checkable, but the response is produced by the
  facilitator, so a client must verify the hash rather than trust the object.

**Not done:** the decision this reading feeds — whether COB/1 implements an x402 client, interops
with one, or documents why neither — is issue #25 and is not this pass's call. Nothing in the
repository's code changed; this pass is notes only. The A2A steps after §7.1 remain unstarted:
canonicalisation comparison (#22), the `cob.a2a` extension draft (#23), and the Agent Card decision
for `.well-known/cob.json` (#24).

### 2026-10-13 — `canonical.js` against A2A's Agent Card signing requirement

**Read:** A2A specification §8.4.1–8.4.3 and its worked example, from `a2aproject/A2A` `main`,
`docs/specification.md` (released version v1.0.0). Also read, as context and marked as such below,
the open report [a2aproject/A2A#2122](https://github.com/a2aproject/A2A/issues/2122).

**Changed:** `packages/core/test/canonical.test.js` gains a second block with three tests — the
§8.4.1 worked example reproduced byte-for-byte, UTF-16 code-unit key ordering over a surrogate pair,
and ECMAScript number serialisation. `docs/a2a.md` §5 gains the comparison and §7.2 is marked done.
No production code changed: this pass checked an existing claim rather than altering behaviour.

**What was found:** we match the RFC 8785 half of §8.4.1 on all three axes its own summary omits.
Rule 1 of §8.4.1 is protobuf field presence, not canonicalisation — `canonicalize` on the section's
"Original Agent Card" emits a different byte stream, because the field-presence step has not run.
Composing with A2A therefore cannot mean "sign the card with `canonicalize`"; the envelope's
canonical form and the Agent Card's are compatible but not the same operation.

**The uncomfortable part:** A2A's own tracker reports two first-party SDKs disagreeing about exactly
these bytes (#2122). That is a problem in the protocol we are proposing to extend, not in this
repository, and it is recorded rather than smoothed over.

**Not done:** `cob.a2a` (#23), the Agent Card decision (#24) and the x402 decision (#25) are
unstarted. The comparison found no defect in `canonical.js`; it did find that no test runs the RFC's
own reference vectors against it, which is now issue #27.

### 2026-10-15 — the RFC 8785 reference corpus now runs against `canonicalize`

**Read:** the `testdata` directory of `cyberphone/json-canonicalization`, the RFC 8785 reference
implementation, at commit `32a48195b9b20fe67b1795e39e4509f14d860b45` — the six input/output vector
pairs, and the `testdata/README.md` that documents the ES6 number file format.

**Changed:** the six vector pairs are vendored verbatim under `packages/core/test/vectors/rfc8785/`,
with provenance and licence in that directory's README, and
`packages/core/test/rfc8785.test.js` parses each input and asserts that `canonicalize` reproduces
the expected byte stream exactly. The seven `hex-ieee,expected` sample lines printed in the upstream
README are vendored alongside them and driven through the same test. The core suite goes from 173 to
180 tests. No production code changed: this pass checked the claim §5 makes rather than altering
behaviour. The increment is issue #27.

**What was found:** all thirteen vectors pass. The claim "we match RFC 8785" now rests on the RFC's
own corpus rather than only on tests written from our reading of it. Two honest limits, both in the
test's comments: the corpus is JSON text while `canonicalize` takes a value, so `JSON.parse` sits in
the middle — none of these six vectors depends on anything it cannot carry, but a future vector
could; and the full ES6 number corpus is a 100-million-line download that is not vendored, so the
number axis is sampled by the seven documented examples — which do reach `-0` and the 2^53 boundary —
rather than proved over the generator's whole output.

**Not done:** the number corpus remains unproved; producing a bounded local subset would mean
reimplementing `numgen.js`, which is a pass of its own. The steps after this one are still unstarted:
`cob.a2a` (#23), the Agent Card decision (#24) and the x402 decision (#25).

### 2026-10-22 — no A2A change: the draft was reverted for a verifier bug

**Read:** A2A 1.0 from `a2aproject/A2A` `main` at commit
`98279d62316361ba8451eaef300f72b72e169185` — §3.2.6, §4.6, §8 — the normative
`specification/a2a.proto` at blob `2814f0f9a8a3db0fa1976dd4aece8ce38700a0bf`, and the extensions
documentation. This was for a draft of `cob.a2a` (#23).

**Changed:** nothing in the repository's A2A surface. A full draft of #23 was written — the URI, a
`required: false` declaration with `params.agent`, the envelope as a JSON string in
`Message.metadata`, and activation through both `A2A-Extensions` and `Message.extensions` — and then
reverted before commit. Issue #18, a reproducible `verifyEnvelope` bypass in which
`clockSkewMs: Infinity` disabled the future-created check, outranks the A2A track under `pass.md` §2
and D-2 rule 4, so the pass fixed that instead. The shape of the draft is recorded here; the full
text is not in the repository.

**Not done:** #23 remains open and unstarted. #24 and #25 are unchanged. The next A2A increment is
to write the draft again, carrying in the questions it raised: A2A retries versus COB's nonce
uniqueness, what activates an envelope in a push notification, and how one Agent Card can name more
than one COB identity.

### 2026-10-29 — `cob.a2a` drafted; the envelope moves in metadata

**Read:** A2A's extensions documentation (declaration, `required`, activation, versioning, the
`A2A-Extensions` header) and `a2aproject/A2A` `main`'s `specification/a2a.proto`, for the exact fields
this draft relies on: `AgentExtension`, `Message.metadata`, `Message.extensions`, and the metadata
maps on `Task`, `TaskStatusUpdateEvent`, and `Artifact`. Nothing about A2A below is second-hand.

**Changed:** new [`spec/COB-A2A.md`](../spec/COB-A2A.md), a draft of #23. It defines the extension URI
`…/a2a/cob/v1`, a `required: false` declaration whose `params.agent` is the COB identity the endpoint
speaks for, `Message.metadata["cob.envelope"]` as the envelope object, the requirement that
`Message.extensions` list the URI, and activation through `A2A-Extensions` with an echo rule. It adds
no A2A task state; `cob.payment.status` is a non-authoritative annotation for the COB/1 §8.5 states.
§7.3 above is marked drafted, `CHANGELOG.md` records the new file, and `ROADMAP.md` moves #23 to 🚧 —
not ✅, because there is still no implementation and no test.

**Decisions worth naming.** The envelope is carried as an object rather than the JSON string the
reverted 2026-10-22 sketch used: COB/1 signs the canonical form of the value, not the bytes as they
were serialised, and A2A's `metadata` is already a JSON object. `required` is `false` because an
agent that does not understand COB/1 must still be able to talk A2A; the cost is that a server can
silently ignore a payment request, so the client's signal is the response echoing the URI. Replay is
scoped to the COB identity, not to an A2A task, because A2A retries must not turn one envelope into
two payments.

**The uncomfortable parts, recorded rather than smoothed over.** `cob.payment.status` is ordinary
metadata: it is not signed and cannot be used to settle. The extension authenticates nothing about
the A2A endpoint; a valid envelope from an unknown key is still a valid envelope from an unknown key.
And the extension carries a receipt, which is still a claim (T11) — it is not a settlement rail, and
issue #25 remains the place where that is decided.

**Not done:** there is no implementation and no conformance vector, so the draft is not a stable
surface. #24 (Agent Card discovery) and #25 (x402) are untouched. The open questions in §10 are real:
one Agent Card cannot name several COB identities, activation on a push notification is undefined,
and a receipt might belong in `Artifact.metadata` rather than a `Message`.

**Next:** make the draft concrete with a small adapter in `packages/core` that builds and reads the
declaration and the metadata envelope, with tests for the `to` check, the `Message.extensions`
requirement, and the echo rule. If a reproducible bug arrives first, it still wins.

### 2026-11-03 — the adapter: declaration and metadata, tested

**Read:** the draft itself and `packages/core/src/envelope.js`, because the adapter's job is to reuse
that verification rather than restate it. No new external specification was read this pass; nothing
below is a new claim about A2A or AP2.

**Changed:** new [`packages/core/src/a2a.js`](../packages/core/src/a2a.js), exported from the package
entry point. `createCobExtension(agent)` builds the §4 declaration and refuses an agent id that is not
`cob:agent:…`. `validateCobExtension(extension)` reads a received declaration and refuses
`required: true`; an absent `required` is accepted as `false`, because A2A declarations are proto3
messages where a default-false boolean has no presence. `attachCobEnvelope(message, envelope)` puts a
structurally valid envelope at `metadata["cob.envelope"]` and adds the URI to `extensions` without
duplicating it. `readCobEnvelope(message, { agent, … })` refuses a message that lists the envelope but
not the URI, verifies the envelope (signature, clock, structure), and checks `to` against the
receiver's own `params.agent`. 19 tests in `packages/core/test/a2a.test.js`.

`spec/COB-A2A.md` no longer says it has no implementation; §4 now records the absent-`required`
reading. `CHANGELOG.md` and `ROADMAP.md` are updated. Issue #29 is the source of the increment.

**The uncomfortable part that did not move:** the adapter implements §4–§5 and nothing else.
Activation (§6) is an HTTP request header and an echo on the response, so it has no home in a package
with no transport, and it is not implemented. A client can still send a payment request that a server
silently ignores; the adapter does not check the echo for it. There are no conformance vectors, so
another implementation still cannot prove it agrees with this one. And a `cob.payment.receipt` remains
a payee-signed claim (T11): `readCobEnvelope` verifies who signed it, not that a transfer happened.

**Not done:** activation and echo; a conformance vector; #24 (Agent Card discovery) and #25 (x402)
untouched; the §10 open questions are unchanged.

**Next:** either an activation/echo helper attached to whichever transport binding lands first (#3), or
a conformance vector for the declaration-and-metadata surface that now exists. If a reproducible bug
arrives first, it still wins.

### 2026-11-05 — activation and echo as header helpers, not yet wired to a transport

**Read:** `spec/COB-A2A.md` §6 and the adapter from 2026-11-03. No external specification was read
this pass, so nothing below is a new claim about A2A. The one A2A rule it relies on — extensions are
inactive until a request names them in `A2A-Extensions` — comes from the 2026-10-29 reading.

**Changed:** four header-value functions in `packages/core/src/a2a.js`, exported from the package
entry point. `parseA2AExtensions` splits the comma-separated list; `withCobActivation` writes the
request header without dropping other extensions; `isCobExtensionActive` applies §6.2's two
conditions (the server's own declaration *and* the request header) and returns `false` when either is
missing; `assertCobExtensionEchoed` applies §6.4 on the client. 17 new tests (223 total), including
the two failures the issue named: an inactive envelope is not read as a payment request, and a
payment request whose response does not echo the URI is not treated as delivered. `spec/COB-A2A.md`
gains a non-normative implementation note and a change-log row; no rule changed, and the wire format
did not change.

**The uncomfortable part that did not move:** these helpers take header values, and nothing in this
repository opens an HTTP connection, so no real exchange exercises them. Issue #30 stays open until
the first transport binding (#3) attaches them. A2A's documentation and the x402 extension still
disagree about the header name (`A2A-Extensions` versus `X-A2A-Extensions`); this draft follows A2A
and records the discrepancy, and this pass did not resolve it. There are still no conformance
vectors, and a `cob.payment.receipt` is still a payee-signed claim (T11), not settlement evidence.

**Not done:** transport attachment (#3), conformance vectors, the #24/#25 decisions, and the §10
open questions.

**Next:** attach these helpers to the first transport binding and test one silent-ignore response end
to end, or write a conformance vector for the declaration-and-metadata surface. A reproducible bug
still wins.

### 2026-11-12 — conformance vectors for the declaration and activation rules

**Read:** `spec/COB-A2A.md` §3–§7 and `packages/core/src/a2a.js`. No external specification was read
this pass, so nothing below is a new claim about A2A.

**Changed:** new [`spec/test-vectors/a2a/v1.json`](../spec/test-vectors/a2a/v1.json) — 33 vectors
written by hand from the draft's rules, not exported from the implementation. §4 declaration (8),
§6.1 header parsing and the activation writer (8), §6.2 both activation conditions (6), §6.4 echo (5),
and the §3/§5/§7 preconditions that refuse before a signature is checked (6). New
[`spec/test-vectors/README.md`](../spec/test-vectors/README.md) fixes the
`cob-conformance-vectors/1` format, the refusal labels, the provenance rule, and the gaps.
`packages/core/test/a2a-vectors.test.js` consumes the file: 38 tests (5 format checks and one per
vector). The core suite goes from 226 to 264 tests. No production code changed; the spec's status
line, its §6 implementation note, and its change log record the vectors, with no normative change.
This is the first slice of issue #5, which stays open.

**The uncomfortable part.** The suite proves the rejection side of the seam and the pure header
rules; it cannot yet prove an accepted `read-envelope`, because that needs a signed envelope. Writing
that fixture now would pin one signer's bytes before the COB/1 envelope vectors exist, so the suite
still cannot show that two implementations agree on signature verification. And nothing is attached
to a transport, so issue #30's two failures are pinned as helper-level tests, not as an exchange over
HTTP. A conformance suite for a surface with no transport is a specification check, not an
interoperability proof.

**Not done:** transport attachment (#3); signed-envelope and accepted-read vectors; the payment
substate's allowed values; #24 (Agent Card), #25 (x402), and #20 (compose-or-compete) untouched.

**Next:** attach the §6 helpers to the first transport (#3) and exercise one silent-ignore response
end to end, or add the COB/1 envelope vectors that an accepted-read vector depends on. A reproducible
bug still wins.

### 2026-11-24 — the payment substate is read, and a contradiction is reported

**Read:** `spec/COB-A2A.md` §7 and `packages/core/src/a2a.js`. No external specification was read
this pass, so nothing below is a new claim about A2A.

**Changed:** two functions in `packages/core/src/a2a.js`, exported from the package entry point.
`readCobPaymentStatus(message)` returns one of the six COB/1 wire states or `null` for an absent,
non-string, or unrecognised value; `draft` is ignored because it is local-only. It throws only for a
message that is not an object, never for a bad annotation. `checkCobPaymentStatus(message, envelope)`
returns the status and, when the envelope is a `cob.payment.receipt`, a
`SUBSTATE_CONTRADICTS_ENVELOPE` problem unless the annotation is `submitted` or `settled`. The
envelope is not re-verified or rejected: the caller reports the bad annotation and keeps the verified
envelope, as §7's **SHOULD** asks. A payment request imposes no constraint, because a message may
re-carry an old request after the payment moved on. 12 tests. `spec/COB-A2A.md` §7 gains a
non-normative implementation note and a change-log row. No rule changed and the wire format did not
change.

**The uncomfortable part that did not move:** the annotation is unsigned and remains display-only.
The checker makes the rule testable; it does not make the message trustworthy. Anything between the
two agents can rewrite `cob.payment.status`, and a client that ignores the report is no worse off
than before. Settlement is still the envelope plus the local `Payment` state machine.

**Not done:** conformance vectors for the two new helpers; transport attachment (#3), so #30 is
still blocked; the accepted `read-envelope` vector; #24 (Agent Card), #25 (x402), and #20
(compose-or-compete) untouched.

**Next:** attach the §6 helpers and this substate check to the first transport (#3), or add vectors
for §7's annotation rules. A reproducible bug still wins.

### 2026-11-26 — §7's annotation rule becomes a conformance vector

**Read:** `spec/COB-A2A.md` §7, `spec/test-vectors/a2a/v1.json`, and the two substate helpers in
`packages/core/src/a2a.js`. No external specification was read this pass, so nothing below is a new
claim about A2A.

**Changed:** 21 hand-written vectors add §7 to the conformance suite: the six wire states; the
values that must be ignored (absent, unknown, non-string, local-only `draft`, missing metadata); and
the non-contradiction rule (a receipt annotated `requested`, `authorized`, `failed` or `expired`
contradicts it; `submitted` and `settled` do not; a request is unconstrained). The runner gains
`read-payment-status` and `check-payment-status`; it compares a boolean contradiction, not the
implementation's problem code. `spec/COB-A2A.md` §7 now names the four and the two instead of giving
`requested` as the only example, and the status line says §4–§7. No wire change.

**The uncomfortable part:** the spec's status line and its 2026-11-12 change-log row claimed §7 was
pinned by vectors when the suite had only one vector showing an annotation is not an envelope. The
README was honest about the gap; the spec was not. Writing the vectors also exposed that the
normative text named one contradictory state while the adapter rejected four. Both were defensible
readings; only one was written down. The pass wrote the four down, so the next disagreement can be
about the rule rather than about what the rule says.

**Not done:** the annotation is still unsigned and display-only; the envelope in the check vectors is
only a `{ "type": … }` carrier, not a verified envelope; the accepted `read-envelope` vector still
needs a signed fixture; #3 (transport) and #30 remain blocked; #24, #25 and #20 are untouched.

### 2026-12-01 — the accepted `read-envelope` vector, with a fixed signed fixture

**Read:** `spec/COB-A2A.md` §3 and §5, the `read-envelope` vectors in
`spec/test-vectors/a2a/v1.json`, `readCobEnvelope` in `packages/core/src/a2a.js`, and the scope note in
`spec/test-vectors/README.md`. No external specification was read this pass, so nothing below is a new
claim about A2A.

**Changed:** two vectors close the accept-path gap. One accepts a fixed signed `cob.message` whose
`to` is the receiver's declared `params.agent`; the other refuses the same envelope when the receiver
declares a different agent. The fixture was signed once with a throwaway key over the canonical form;
the private half was discarded and only the public key and signature are committed. The vector pins
the clock with `now`, the runner converts that RFC 3339 string to a `Date`, and it asserts the returned
envelope's `id` so a vector cannot pass on the wrong object. The runner also gains a `to-mismatch`
refusal label. `spec/COB-A2A.md`'s status sentence, its change log and `ROADMAP.md`'s #23 line no longer
say the accept path has no vector. No wire change.

**The uncomfortable part:** the previous README said a signed vector "belongs to the COB/1 vectors,
not to the A2A file", and this pass added one anyway. The distinction it now draws is narrow: the
vector pins the A2A accept path and the `to` check, not the signature rule. That is defensible, but it
is still true that the fixture can only be right if the canonical form is right. The RFC 8785 corpus
run by `canonical.test.js` makes a wrong fixture less likely; it does not make this vector a substitute
for the COB/1 envelope vectors. If a later pass finds the fixture disagrees with a correct
canonicaliser, the fixture is the thing to fix.

**Not done:** no tampered-signature or expired vector here, because those are COB/1 rules; #3
(transport) still leaves §6 unproven end to end and #30 blocked; #24, #25 and #20 are untouched; #5's
envelope, identity and canonicalisation categories are still open.
