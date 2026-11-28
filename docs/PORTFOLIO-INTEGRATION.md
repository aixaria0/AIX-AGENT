# Portfolio integration — architecture decisions

Scope: authenticated screening of the owner's full portfolio (80 repositories including AIX Agent), retrieval of 79 recursive repository trees and 65 README files, followed by selective source inspection for transferable capabilities. One repository was empty. This is not an exhaustive source audit or proof that upstream implementations pass all their claims.

## Browser-native capability catalog

| Capability | Authority | Network | Mutation | Evidence |
|---|---|---|---|---|
| Typed task check | Bounded deterministic comparison | None | None | Expected result and negative control |
| Receipt audit | Digest consistency; optional external digest pin | None | None | Mutation rejection |
| Memory recall | Advisory lexical relevance | None during ranking; selected context sent with request | Existing agent-local history only | Selected records |
| Zero-token routing | Fail-closed eligibility filter | Provider catalog | None | Exclusion reasons |
| Invocation allowance | Local model HTTP attempt counter | Selected provider | None | Used/limit in receipt |
| Deliberate synthesis | Advisory model review | Selected provider | None | Candidate outputs and review label |

## Source-informed architecture

- CHIMERA-ONE: typed capability catalog and explicit trust boundaries. See the public repository's catalog implementation.
- Chimera-AG: conservative free-model eligibility and bounded deterministic typed-task verification.
- Aether Runtime OS: explicit evidence integrity and planted negative controls.
- CHIMERA-OMEGA-public: caller-pinned evidence integrity and contradiction handling.
- RitualGraph: declared invariant evaluation, separate from epistemic claims.
- RCHAIN-COMPLIER: task-bound verification and independent evidence boundary; no chain-native or signed assurance engine is claimed here.
- PERSONAL-LLM-SANCTUM: measured multi-model execution paths.
- Omni: evidence receipt and portable verification principles.
- Strategic Intelligence Lattice: explicit resource allocation and bounded execution; no claim of optimal allocation.
- Other inspected private runtimes informed memory and call-budget architecture. No private source, repo inventory, credentials, or raw private evidence is included in this public repository.

## Excluded/deferred

Chain-native execution, specialized quantum solvers, market/trading apps, OSINT collectors, offensive security harnesses, legacy/scaffold UI and background execution were not transplanted into the static browser surface. They need separate authorized adapters and domain-specific validation. The existing browser API, file, image and research workflows remain.

## Boundaries

The typed verifier supports only the three declared task schemas. Model agreement is not deterministic verification. The imported receipt auditor checks a digest, schema, optional externally supplied pin and a negative control; it does not attest provider execution or independently establish truth. Zero-token policy only accepts loopback or explicit live OpenRouter free slots, and fails closed on missing prices. Local services, quotas and other fees may apply. The HTTP attempt budget counts model requests and retries, not cost, search/catalog traffic or external provider billing.
