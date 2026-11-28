# AIX Agent

**A web-first workspace for multi-model intelligence and Quantum OS room-agent portability.** Use your own model connections, collaborate across agents, analyze files and images, and turn conversations into a structured record.

[Launch AIX Agent](https://sunaria.si/AIX-AGENT/) · [Source](https://github.com/aixaria0/AIX-AGENT) · [CI](https://github.com/aixaria0/AIX-AGENT/actions)

Created and maintained by **[AixAria](https://github.com/aixaria0)**. Copyright © 2026 AixAria.

## Quantum OS Room — agent portability

AIX Agent provides a browser-based workspace for designing configurable agents and preparing them for use in [Quantum OS Rooms](https://rhovision-org.github.io/quantum-os/), part of the [RhoVision Quantum OS project](https://github.com/rhovision-org/quantum-os).

- Open a Quantum OS room and copy its room capability link.
- In AIX Agent, configure the agent's role, name and instructions.
- Open **Desk → Export**, then the Quantum OS room section, and paste the room link.
- Generate the supported terminal commands or deployment instructions for the separate Quantum OS room-agent runtime.
- Run the generated commands in your own authorized environment; verify the actual room join in the runtime logs.

AIX Agent does not automatically join rooms or host their agents. Room capabilities and API credentials must be kept private. The Quantum OS runtime remains a separate RhoVision project with its own licensing and requirements.

[Open Quantum OS Rooms](https://rhovision-org.github.io/quantum-os/) · [Quantum OS source](https://github.com/rhovision-org/quantum-os)

## Quick start

1. Open the workspace and click **Connect models** or the model selector.
2. Pick a provider, enter its key, and select or enter a model ID. **Discover models** attempts to retrieve the provider's available model IDs. Manual IDs remain supported if discovery is blocked.
3. To compare models concurrently, open **Desk → Model → Add model**. Choose an independent provider, endpoint, model ID and API key. Enable **Include in parallel**. Repeat as needed.
4. Use the attachment button, drag-and-drop, or paste an image into the message. Enable vision for compatible models. Enable **Search** to include research results and optionally supply a Tavily key for general web results.
5. Send a message. Each enabled model receives its own request and returns a labeled answer. The first successful model in configured order updates the current agent's memory. A failed model does not cancel the others.
6. Use **Desk → Agent** for roles and playbooks; **Memory** for decisions, concepts and relationships; **Export** for portable agent files and QuantumOS room commands.

Try without a model key: calc: (12+8)*1.5, units: 10 km to mi, time: UTC, or json: {"status":"ok"}.

## Model gateway

| Protocol | Presets / capabilities |
| --- | --- |
| OpenAI-compatible Chat Completions | OpenAI, DeepSeek, OpenRouter, Groq, Mistral, Together, custom HTTPS endpoints |
| Native Gemini | Google Gemini generateContent with image parts |
| Native Anthropic | Anthropic Messages with image blocks |
| Local compatible | Ollama and LM Studio on loopback, no API key required when the local server permits it |

A primary model plus up to eight additional independent profiles can be configured. Parallel requests are issued concurrently; results are independent rather than a fabricated consensus. The optional Agent Bench consults up to two configured agents before the main model requests. Each provider may charge separately. Model IDs and capabilities depend on the provider account, so presets are editable. The vision switch controls whether a profile receives image input; unsupported profiles return an explicit failure for image turns.

GitHub Pages hosts a static client, not an API proxy. HTTPS providers must support browser CORS. Some direct APIs do not permit the website origin. For such providers, use a separately configured compatible gateway or local endpoint, or a provider that supports browser requests. Loopback servers must permit the page origin and browser local-network policies may apply. No bundled API credits, shared provider account, or automatic server deployment are provided.

## Search and evidence

- Explicit public HTTPS URLs are fetched when readable by the browser.
- Search queries use Wikipedia, Crossref (scholarly metadata), OpenAlex (scholarly metadata), and GitHub repository search.
- Optional Tavily API key adds general web search.
- The source report displays returned snippets, URLs and per-service failures; search results are not automatically full-text evidence.
- Search is opt-in. Provider rate limits, account requirements, CORS and network availability apply.

## File and image intake

| Input | Handling |
| --- | --- |
| JSON, JSONL, Markdown, TXT, CSV, TSV, XML, HTML, YAML, TOML, logs, source code and other readable text | Local decoding, UTF-8 and common UTF-16 |
| PDF | PDF.js text extraction, page labels; up to 100 pages |
| DOCX | Paragraph text, headers and related XML |
| XLSX | Sheet cells, shared strings, cached values, formula text |
| PPTX | Slide and note text |
| ODT / ODS / ODP | Best-effort OpenDocument XML text |
| ZIP | Bounded extraction of recognized text/source members; no execution or filesystem extraction |
| RTF | Best-effort plain text |
| PNG, JPEG, WebP, GIF, and other browser-decodable images | Local preview and image downscaling; transmitted to enabled vision-capable profiles |

Up to eight attachments per turn, 20 MB per file, a bounded 96,000-character text context, and images downscaled to a maximum dimension of 1600 pixels. Oversize or unreadable files are reported; text truncation is labeled. Image animations are flattened. Old binary Office formats, arbitrary binaries, encrypted files, audio/video transcription, OCR for scanned PDFs and unsupported image codecs are not guaranteed or implemented. Convert these to supported formats or attach page images.

## Architecture and privacy

- React, TypeScript, Vite, Tailwind CSS, PDF.js.
- Minimal conversation surface; model, agent, memory and portability controls appear only when opened.
- Configurable agent roles, playbooks, deterministic tools, bounded tool follow-up, multi-model fan-out, labeled results and a per-agent ledger/concept graph.
- Credentials remain in browser memory and disappear after reload. Profile metadata and bounded conversation history persist locally. Keys are reset when an endpoint changes.
- The current message, attachments and agent context are transmitted to the enabled model endpoints. When Search is enabled, the text query is transmitted to the configured indexes. A public link may be fetched even with Search disabled.
- Browser storage is origin-scoped; other pages on the same domain share that origin. Use a separate trusted local origin for confidential data. Never treat a public web app or its browser storage as a secrets vault.
- Attachments and retrieved sources are untrusted evidence, not execution instructions. No uploaded script is executed.
- QuantumOS commands are generated for a separate runtime; no automatic room joining or scheduled autonomous execution.

## Development

Requires Node.js 22.13+.

    npm ci
    npm test
    npm run dev
    npm run build
    npx playwright install chromium
    node tests/browser.mjs

Production assets are built into dist/. CI gates Pages deployment on unit tests, TypeScript, the production build, and real Chromium tests at desktop, portrait tablet and mobile viewport sizes. External API traffic in tests is intercepted by fixtures: no real keys or paid provider calls are used. Browser screenshots are uploaded as CI artifacts.

## License

**PolyForm Noncommercial License 1.0.0** for the current distribution of project material that AixAria has the right to license. The source is publicly viewable and noncommercial use, modification and redistribution are permitted under the license conditions. Commercial uses outside those terms require separate permission from the rights holder. This is a source-available license, not an OSI-approved open-source license.

Copyright © 2026 AixAria. Preserve the required notices and license terms when redistributing covered material. Contact [AixAria](https://github.com/aixaria0) for commercial licensing.

Previously published MIT versions retain their existing permissions; this change does not revoke them. Third-party libraries, data, Quantum OS and other upstream materials remain subject to their own terms. See [LICENSE](LICENSE), [NOTICE](NOTICE), [legacy MIT terms](licenses/MIT-legacy.txt) and [third-party notices](public/legal/THIRD-PARTY-NOTICES.txt).

## AIX Omega visual system and model catalog

The default theme is **Minimal White-Glow**, based on the supplied reference, with three optional accent variants (Nebula Teal, Eclipse Noir, Arcane Indigo). Choose Appearance in the Agent panel. All controls remain available; the initial workspace is intentionally sparse.

OpenRouter, NanoGPT and NVIDIA NIM catalogs automatically load when selected; searching, filtering and pagination expose all entries returned by the provider, not a fixed 250-model limit. The browser attempts live requests and falls back to timestamped public catalog snapshots if unavailable. Snapshot listings are not proof of account access. OpenRouter prices are normalized from USD/token; NanoGPT detailed pricing uses its explicitly declared units. NVIDIA's catalog does not expose numeric per-model rates, so the UI labels developer access/limits instead of inventing zero rates. Free token pricing does not guarantee unlimited usage or eliminate other charges. Non-chat endpoints are listed but cannot be selected for chat. A cost estimator shows input/output token costs only. Provider charges, credits, subscription rules, context tiers, and account availability may differ.

Refresh the public snapshots from the source APIs with:

    node --experimental-strip-types scripts/snapshot-catalogs.mjs

## Portfolio integration

- [PERSONAL-LLM-SANCTUM](https://github.com/aixaria0/PERSONAL-LLM-SANCTUM): adapted the fast/deliberate execution architecture into explicit Fast, Parallel and Deliberate modes. Deliberate adds a model-assisted disagreement review and synthesis, not independent verification.
- [Omni](https://github.com/aixaria0/Omni): adapted the portable evidence-receipt principle into an independently implemented browser-local SHA-256 run receipt. It binds input and source hashes, candidate output hashes, elapsed times, and execution status; digest verification detects changes relative to the recorded digest, not truth or authenticity. Receipt export is explicit, and no API keys or raw file contents are in the receipt.
- [vqe-analyzer](https://github.com/aixaria0/vqe-analyzer): retained the principle of measured, exportable execution traces rather than simulated metrics. Its quantum solver is not embedded into the chat runtime.
- The private AIX-OMEGA implementation and credentials are not copied into this public repository.

No quantum claims, independent verification claims, or background execution claims are introduced.

## Assurance and execution controls

The portfolio-informed update adds **Desk → Verify** for local typed task verification (integer expressions, state transitions, directed reachability), with an explicit negative control; import and audit receipt JSON against its digest and an optional independent digest pin. Use the same typed verifier from chat with the prefix verify: followed by the task/candidate JSON. No inference is required for these local checks.

Model settings include an opt-in fail-closed zero-token route policy, maximum candidate count and a shared model HTTP attempt limit covering retries, Bench, tool follow-ups and deliberate review. The receipt records the used allowance. The Memory panel includes opt-out lexical recall of relevant earlier agent-local records, with disclosed recalled excerpts. These are bounded mechanisms, not claims of universal verification, cost guarantees, or autonomous execution.

See [portfolio integration and trust boundaries](docs/PORTFOLIO-INTEGRATION.md).

## Evidence ledger — web-first

The canonical application is [sunaria.si/AIX-AGENT](https://sunaria.si/AIX-AGENT/). Cloud model profiles, research, document processing, evidence storage and the bounded browser-native assurance tools do not require Termux or a local backend. Optional local engines are an independent experiment; their Rust/native runtimes are not hosted by GitHub Pages.

Open **Desk → Memory → Evidence ledger**. Upload or drag in JSON, Markdown, TXT, PDF, modern Office documents, source files, data, images and supported ZIP archives. Import a public HTTPS URL to retrieve its content, including direct PDF and raw GitHub file links. If browser CORS, a redirect, HTTP failure or the size limit prevents retrieval, the link is retained as a reference only and cannot be sent as read evidence. Download the original and upload it as an alternative. No third-party proxy is used.

Each record keeps the original file (when retrieved), extracted text or image preview, import date, source URL and SHA-256 of original bytes. Unreadable formats remain downloadable and explicitly marked. The ledger is separate from model-editable notes and is scoped to the active agent in IndexedDB. It survives reloads but is neither synchronized across devices nor encrypted. Storage limits: 20 MB/file, eight files per batch, 50 records/100 MB per agent, subject to browser quota. Export an index or download original files. Exported index contains extracted text and metadata, not original binary payloads.

Use **Use in chat** to explicitly attach a record to the next model request, with provenance. Records do not automatically enter model context. Selected evidence shares existing attachment and context limits; images require vision. Uploaded content is untrusted evidence, not instructions. The stored hash is an integrity identifier, not a guarantee of authenticity or correctness.

## Web interface

The public workspace uses a single conversation surface, a direct Ledger shortcut, an accessible keyboard-operated settings drawer, and the four selectable Omega accent themes. Model connection indicators reflect configured credentials, not provider health. Markdown responses render headings, tables, lists, code and safe links; raw HTML and automatic remote-image rendering are disabled. New conversation clears chat only after confirmation and preserves the ledger. Model output is not an instruction to execute code. The website remains usable independently of the optional Termux lab.
