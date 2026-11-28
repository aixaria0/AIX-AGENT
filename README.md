# AIX Agent

**A portable, local-first cognitive workspace.** Compose specialized agents, connect a model of your choice, and turn conversations into structured records of decisions, questions and concepts.

[Launch the workspace](https://sunaria.si/AIX-AGENT/) · [Source code](https://github.com/aixaria0/AIX-AGENT)

Maintained by **AixAria**.

## What it does

| Capability | Implementation |
| --- | --- |
| Agent composition | Up to eight independent agent profiles; role, instructions, playbook and response intensity |
| Model portability | OpenAI-compatible HTTPS endpoints; loopback Ollama or LM Studio when browser policy allows |
| Bench | Ask up to two other configured agents for input before the primary response; all use the selected model connection |
| Structured memory | Per-agent conversation, editable decision/question/note ledger, concepts and relations |
| Deterministic utilities | Arithmetic without eval, time zones, unit conversion and JSON outline; usable without an API key |
| Attachments | Local text extraction for plain text, code, JSON, Markdown, simple text PDFs and DOCX; images for compatible hosted models |
| Sources | Browser-readable HTTPS links and optional Wikipedia search; failures are surfaced explicitly |
| Portability | Copy the standing prompt, agent JSON and curl template; generate optional QuantumOS room peer commands |

## Quick start

1. Open the workspace and select **Desk**.
2. Choose a provider, confirm its base URL and model ID, then enter your own API key if required.
3. Configure a role and optional playbook. Close the panel and send a message.
4. Try a keyless command such as **calc: (12+8)*1.5**, **units: 10 km to mi**, **time: UTC**, or **json: {"status":"ok"}**.
5. Enable Bench after creating additional agents. Inspect the ledger and concept relationships in the workspace.
6. Export your agent configuration when moving to another compatible runtime.

Provider presets are starting points, not guarantees of service or current model availability. The browser must be permitted by the provider's CORS policy. A local model must allow the origin of the page; HTTPS and browser local-network access restrictions may also apply. No hosted model or API credits are included.

## Architecture

- **UI:** Responsive three-pane workspace with agent navigation, conversation, and live context inspector; React, TypeScript, Tailwind CSS, Vite.
- **Protocol:** a role-specific prompt and structured JSON reply containing speech, tool requests, ledger changes, concepts and links.
- **Runtime:** browser-side model requests and a bounded second tool pass; no shared server credentials, no mandatory backend.
- **Storage:** browser-local agent profiles, limited conversation history, ledger and concept graph. API keys live only in memory and are cleared on reload or endpoint change.
- **Sources:** explicit URL retrieval and optional Wikipedia search; no unrestricted web crawler or server-side proxy.
- **QuantumOS:** optional generated commands for a separate peer process; the site does not automatically join rooms or deploy agents.

## Run locally

Requires Node.js 22.13 or newer.

    npm ci
    npm test
    npm run dev
    npm run build
    npm run preview

The production bundle is written to dist/. Relative asset paths support hosting under a project subdirectory. GitHub Actions runs unit tests, type-checking, a production build, and Chromium smoke tests at desktop and mobile viewport sizes before publishing. Model calls in browser tests use a mock response, not paid credentials.

## Privacy and operational limits

Messages, attachments and agent instructions are transmitted to the endpoint you choose. Search queries are sent to Wikipedia when enabled. Public links are fetched without cookies; many sites prohibit browser cross-origin requests. Attachments are bounded and PDF extraction is best effort, not OCR. Local model connections currently send text only. Hosted image analysis requires model support.

Conversation and agent records are stored in browser storage, which is shared at the origin level with other pages on the same domain. Do not treat this public website as a confidential data vault. Use an isolated local origin for sensitive work. Clear browser site data to delete persisted workspace records. Room capabilities and generated room commands should be treated as secrets. Model-generated records are suggestions, not independently verified facts.

This application makes model calls on demand; it is not an unattended agent scheduler. Provider billing, availability, CORS and model output quality are external constraints.

## License

MIT for the project code that the maintainer has rights to license. Third-party dependencies retain their respective licenses. No third-party service branding or bundled platform scaffolding is included.
