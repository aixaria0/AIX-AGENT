import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Copy, Eye, Hand, MessagesSquare, Paperclip, Plus, ScrollText, Shield, Trash2 } from "lucide-react";
import { completeAgent, openSources } from "@/lib/agent-chat";
import { directComplete } from "@/lib/direct-chat";
import { runNeeds, soloTool } from "@/lib/tools";
import { readUpload } from "@/lib/read-file";
import { REPO_URL, ROOM_HOME, hostBlock, renderSheet, roleOf, terminalScript } from "@/lib/agent-spec";
import { parseRoom } from "@/lib/agent-spec";
import {
  ENDPOINTS,
  PLAYBOOKS,
  STANCES,
  agentFile,
  applyLedger,
  applyMind,
  curlExport,
  emptyStore,
  endpointOf,
  freshAgent,
  isDirectBase,
  loadStore,
  parseReply,
  roomSpecFrom,
  saveStore,
  sessionPrompt,
  stanceOf,
  starters,
  standingPrompt,
  type AgentDraft,
  type DeskStore,
  type EndpointId,
  type LedgerItem,
  type PlaybookId,
  type Relation,
  type StoredConcept,
  type Turn,
} from "@/lib/portable";

const ICONS = {
  facilitator: MessagesSquare,
  skeptic: Shield,
  scribe: ScrollText,
  greeter: Hand,
  observer: Eye,
  custom: Plus,
} as const;

type Held = { id: string; name: string; text?: string; image?: string; error?: string };
const HELD_KEY = "aix-agent-held";

export function Desk() {
  const [store, setStore] = useState<DeskStore>(() => emptyStore());
  const [ready, setReady] = useState(false);
  const [key, setKey] = useState("");
  const [draft, setDraft] = useState("");
  const [held, setHeld] = useState<Held[]>([]);
  const [heldReady, setHeldReady] = useState(false);
  const [searchOn, setSearchOn] = useState(false);
  const [bench, setBench] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [deskOpen, setDeskOpen] = useState(false);
  const [touched, setTouched] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const loaded = loadStore();
    setStore(loaded);
    setReady(true);
    try {
      const raw = sessionStorage.getItem(HELD_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Held[];
        if (Array.isArray(parsed)) {
          const next = parsed.flatMap((item) => {
            if (!item || typeof item.name !== "string" || typeof item.text !== "string" || !item.text.trim()) return [];
            return [{ id: typeof item.id === "string" ? item.id : crypto.randomUUID(), name: item.name.slice(0, 80), text: item.text.slice(0, 24000) }];
          });
          if (next.length) setHeld(next.slice(0, 4));
        }
      }
    } catch {
      /* ignore a bad draft */
    }
    setHeldReady(true);
  }, []);

  useEffect(() => {
    if (store && ready) saveStore(store);
  }, [store, ready]);

  useEffect(() => {
    if (!heldReady) return;
    try {
      const slim = held.flatMap((item) => (item.text ? [{ id: item.id, name: item.name, text: item.text.slice(0, 24000) }] : []));
      if (slim.length === 0) sessionStorage.removeItem(HELD_KEY);
      else sessionStorage.setItem(HELD_KEY, JSON.stringify(slim));
    } catch {
      /* private mode */
    }
  }, [held, heldReady]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(null), 1600);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const agent = store?.agents.find((item) => item.id === store.currentId) ?? null;
  const thread = store && agent ? store.threads[agent.id] : null;

  useEffect(() => {
    const node = scroller.current;
    if (!node) return;
    node.scrollTop = node.scrollHeight;
  }, [thread, busy]);

  function patchStore(partial: Partial<DeskStore>) {
    setStore((current) => (current ? { ...current, ...partial } : current));
  }

  function patchAgent(partial: Partial<AgentDraft>) {
    setStore((current) => {
      if (!current) return current;
      return {
        ...current,
        agents: current.agents.map((item) => (item.id === current.currentId ? { ...item, ...partial } : item)),
      };
    });
  }

  function setThread(messages: Turn[], ledger: LedgerItem[], mind?: { concepts: StoredConcept[]; relations: Relation[] }) {
    setStore((current) => {
      if (!current) return current;
      const prev = current.threads[current.currentId];
      return {
        ...current,
        threads: {
          ...current.threads,
          [current.currentId]: {
            messages,
            ledger,
            concepts: mind ? mind.concepts : prev?.concepts ?? [],
            relations: mind ? mind.relations : prev?.relations ?? [],
          },
        },
      };
    });
  }

  async function copyText(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "true");
      area.style.position = "fixed";
      area.style.left = "-9999px";
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      area.remove();
    }
    setCopied(id);
  }

  function remember(next: string) { setKey(next); }

  async function askAgent(other: AgentDraft, question: string, direct: boolean): Promise<string | null> {
    if (!store) return null;
    const system = `${other.name.trim() || stanceOf(other.stance).label}. ${other.instructions}\n\nAnswer in under 90 words. One JSON object with say. need must be empty.`;
    if (direct) {
      const result = await directComplete({
        baseUrl: store.baseUrl,
        apiKey: key,
        model: store.model,
        temperature: 0.4,
        messages: [
          { role: "system", content: system },
          { role: "user", content: question.slice(0, 2000) },
        ],
      });
      return result.ok ? parseReply(result.content).say : null;
    }
    const result = await completeAgent({
      data: {
        link: store.link,
        baseUrl: store.baseUrl,
        model: store.model,
        apiKey: store.link === "yours" ? key : "",
        temperature: 0.4,
        search: false,
        system,
        messages: [{ role: "user", content: question.slice(0, 2000) }],
      },
    });
    return result.ok ? parseReply(result.content).say : null;
  }

  async function takeFiles(list: FileList | File[]) {
    try {
      const next: Held[] = [];
      for (const file of Array.from(list).slice(0, 4)) next.push(await holdFile(file));
      setHeld((current) => [...current, ...next].slice(0, 4));
    } catch {
      setError("That file could not be read.");
    }
  }

  async function send(text: string) {
    if (!store || !agent || !thread || busy) return;
    const readyFiles = held.filter((file) => !file.error && (file.text || file.image));
    const names = readyFiles.map((file) => file.name);
    const content = [text.trim(), names.length ? `Attached: ${names.join(", ")}` : ""].filter(Boolean).join("\n\n");
    if (!content) return;
    const alone = readyFiles.length === 0 ? soloTool(content) : null;
    if (alone !== null) {
      setError(null);
      setDraft("");
      setHeld([]);
      const userTurn: Turn = { id: crypto.randomUUID(), role: "user", text: content };
      const agentTurn: Turn = { id: crypto.randomUUID(), role: "agent", text: alone };
      setThread([...thread.messages, userTurn, agentTurn].slice(-40), thread.ledger);
      return;
    }
    if (store.link === "yours" && !isDirectBase(store.baseUrl) && !key.trim()) {
      setError("Add an API key in Desk. A local model may not need one.");
      setDeskOpen(true);
      return;
    }
    setError(null);
    setBusy(true);
    setDraft("");
    setHeld([]);
    const userTurn: Turn = { id: crypto.randomUUID(), role: "user", text: content };
    const history = [...thread.messages, userTurn].slice(-12);
    setThread(history, thread.ledger);
    const temperature = agent.heat === "quiet" ? 0.3 : agent.heat === "active" ? 0.9 : 0.6;
    const direct = store.link === "yours" && isDirectBase(store.baseUrl);
    try {
      let attachments = readyFiles.flatMap((file) => (file.text ? [{ name: file.name, text: file.text }] : []));
      if (bench) {
        const notes: string[] = [];
        for (const other of store.agents.filter((item) => item.id !== agent.id).slice(0, 2)) {
          const note = await askAgent(other, content, direct);
          if (note) notes.push(`${other.name.trim() || stanceOf(other.stance).label}: ${note}`);
        }
        if (notes.length) attachments = [...attachments, { name: "bench", text: notes.join("\n\n") }];
      }
      const images = readyFiles.flatMap((file) => (file.image ? [{ name: file.name, dataUrl: file.image }] : []));
      let result: { ok: true; content: string } | { ok: false; error: string };
      if (direct) {
        const packed = await openSources({ data: { text: content, search: searchOn, files: attachments } });
        const apiHistory = history.map((turn) => ({
          role: turn.role === "agent" ? ("assistant" as const) : ("user" as const),
          content: turn.text,
        }));
        const last = apiHistory[apiHistory.length - 1];
        if (last && packed.extra) last.content = `${last.content}\n\n${packed.extra}`.slice(0, 28000);
        if (last && images.length) last.content = `${last.content}\n\nImage attached (${images.map((image) => image.name).join(", ")}). The picture itself was not sent to this local model.`.slice(0, 28000);
        result = await directComplete({
          baseUrl: store.baseUrl,
          apiKey: key,
          model: store.model,
          temperature,
          messages: [{ role: "system", content: sessionPrompt(agent, thread.ledger) }, ...apiHistory],
        });
        if (result.ok) {
          const asked = parseReply(result.content);
          if (asked.need.length) {
            const toolText = runNeeds(asked.need);
            const second = await directComplete({
              baseUrl: store.baseUrl,
              apiKey: key,
              model: store.model,
              temperature,
              messages: [
                { role: "system", content: sessionPrompt(agent, thread.ledger) },
                ...apiHistory,
                { role: "assistant", content: result.content.slice(0, 4000) },
                { role: "user", content: `Tool results, already computed. Use them. need must be empty.\n${toolText}` },
              ],
            });
            result = second.ok ? second : { ok: true, content: JSON.stringify({ say: toolText }) };
          }
        }
      } else {
        result = await completeAgent({
          data: {
            link: store.link,
            baseUrl: store.baseUrl,
            model: store.model,
            apiKey: store.link === "yours" ? key : "",
            temperature,
            search: searchOn,
            system: sessionPrompt(agent, thread.ledger),
            attachments,
            images,
            messages: history.map((turn) => ({
              role: turn.role === "agent" ? "assistant" : "user",
              content: turn.text,
            })),
          },
        });
      }
      if (!result.ok) {
        setError(result.error);
        return;
      }
      const parsed = parseReply(result.content);
      const agentTurn: Turn = { id: crypto.randomUUID(), role: "agent", text: parsed.say };
      const mind = applyMind(thread.concepts ?? [], thread.relations ?? [], parsed.concepts, parsed.links);
      setThread([...history, agentTurn].slice(-40), applyLedger(thread.ledger, parsed.add, parsed.resolve), mind);
    } catch (err) {
      const message = err instanceof Error ? err.message : "";
      setError(message && message.length < 160 ? message : "The call did not finish.");
    } finally {
      setBusy(false);
    }
  }

  function addAgent() {
    if (!store || store.agents.length >= 8) return;
    const next = freshAgent();
    setTouched(false);
    setStore({
      ...store,
      currentId: next.id,
      agents: [...store.agents, next],
      threads: { ...store.threads, [next.id]: { messages: [], ledger: [], concepts: [], relations: [] } },
    });
    setDeskOpen(true);
  }

  function removeAgent(id: string) {
    if (!store || store.agents.length === 1) return;
    const agents = store.agents.filter((item) => item.id !== id);
    const threads = { ...store.threads };
    delete threads[id];
    setStore({ ...store, agents, threads, currentId: store.currentId === id ? agents[0].id : store.currentId });
  }

  if (!agent || !thread) {
    return <main className="min-h-screen bg-bg text-fg">AIX Agent</main>;
  }

  const name = agent.name.trim() || stanceOf(agent.stance).label;
  const prompts = ["calc: (12+8)*1.5", ...starters(agent.stance).slice(0, 2)];

  return (
    <div className="aix-shell flex h-dvh flex-col bg-bg text-fg">
      <header className="aix-header flex shrink-0 items-center justify-between gap-3 border-b border-line px-4 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <Mark />
          <div className="min-w-0">
            <h1 className="text-xs font-medium tracking-widest text-brass uppercase">AIX Agent</h1>
            <p className="truncate text-sm">{name}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" disabled={busy} onClick={() => setThread([], thread.ledger, { concepts: [], relations: [] })} className="min-h-11 px-2 text-sm text-muted">
            New
          </button>
          <button
            type="button"
            aria-expanded={deskOpen}
            disabled={busy} onClick={() => setDeskOpen(true)}
            className="min-h-11 rounded-lg border border-brass px-3 text-sm text-brass"
          >
            Desk
          </button>
        </div>
      </header>

      <div ref={scroller} className="desk-scroll min-h-0 flex-1 overflow-auto">
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-5 px-4 py-6">
          {thread.messages.length === 0 ? (
            <div className="aix-welcome pt-8">
              <p className="aix-kicker">AIX / COGNITIVE WORKSPACE</p><p className="aix-headline">Intelligence, on your terms.</p><p className="aix-status">LOCAL-FIRST • BRING YOUR OWN MODEL</p>
              <p className="mt-2 max-w-md text-sm leading-relaxed text-muted">
                Compose agents, connect your own models, build a living record of decisions and concepts. Exact tools run locally — no key required.
              </p>
              <div className="mt-6 flex flex-col gap-2">
                {prompts.map((line) => (
                  <button
                    key={line}
                    type="button"
                    onClick={() => setDraft(line)}
                    className="min-h-11 rounded-lg border border-line px-3 text-left text-sm"
                  >
                    {line}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            thread.messages.map((turn) => (
              <p
                key={turn.id}
                className={
                  "max-w-[40rem] text-sm leading-relaxed whitespace-pre-wrap " +
                  (turn.role === "user" ? "self-end rounded-lg bg-surface px-3 py-2" : "self-start border-l-2 border-brass pl-3")
                }
              >
                {turn.text}
              </p>
            ))
          )}
          {(thread.concepts ?? []).length > 0 ? (
            <div className="border-t border-line pt-3">
              <p className="text-sm text-muted">Understood</p>
              <ul className="mt-2 flex flex-col gap-1">
                {(thread.concepts ?? []).map((concept) => (
                  <li key={concept.id} className="text-sm">
                    <span className="text-brass">{concept.kind}</span> {concept.name}
                    {concept.note ? <span className="text-muted"> — {concept.note}</span> : null}
                  </li>
                ))}
              </ul>
              {(thread.relations ?? []).map((link) => (
                <p key={`${link.from}-${link.rel}-${link.to}`} className="mt-1 text-sm text-muted">
                  {link.from} → {link.rel} → {link.to}
                </p>
              ))}
            </div>
          ) : null}
          {busy ? <p className="text-sm text-muted">{bench ? "Asking the bench…" : "Reading…"}</p> : null}
        </div>
      </div>

      <form
        className="shrink-0 border-t border-line px-4 py-3"
        onSubmit={(event) => {
          event.preventDefault();
          void send(draft);
        }}
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          void takeFiles(event.dataTransfer.files);
        }}
      >
        <div className="mx-auto w-full max-w-2xl">
          {error ? <p role="alert" className="mb-2 text-sm text-clay">{error}</p> : null}
          {held.length > 0 ? (
            <ul className="mb-2 flex flex-wrap gap-2">
              {held.map((file) => (
                <li key={file.id} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-line bg-surface px-2 text-sm">
                  <span className={file.error ? "text-clay" : ""}>
                    {file.error ? file.error : file.image ? `${file.name} · image` : `${file.name} · ${(file.text?.length ?? 0).toLocaleString()} chars`}
                  </span>
                  <button type="button" className="min-h-11 px-1 text-muted" onClick={() => setHeld((current) => current.filter((item) => item.id !== file.id))} aria-label={`Remove ${file.name}`}>
                    ×
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          <div className="flex items-end gap-2">
            <input
              ref={fileRef}
              type="file"
              className="sr-only"
              multiple
              onChange={(event) => {
                const list = event.target.files;
                const files = list ? Array.from(list) : [];
                event.target.value = "";
                if (files.length) void takeFiles(files);
              }}
            />
            <button type="button" className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-line" onClick={() => fileRef.current?.click()} aria-label="Attach a file">
              <Paperclip className="size-4" aria-hidden="true" />
            </button>
            <label className="sr-only" htmlFor="say">
              Message
            </label>
            <textarea
              id="say"
              value={draft}
              rows={1}
              maxLength={4000}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  void send(draft);
                }
              }}
              placeholder="Message"
              className="min-h-11 flex-1 resize-none rounded-lg border border-line bg-surface px-3 py-2.5 text-sm"
            />
            <button
              type="button"
              disabled={busy || (!draft.trim() && held.every((file) => file.error || (!file.text && !file.image)))}
              onClick={() => void send(draft)}
              className="min-h-11 rounded-lg bg-brass px-4 text-sm font-medium text-brass-ink disabled:opacity-40"
            >
              {busy ? "…" : "Send"}
            </button>
          </div>
        </div>
      </form>

      {deskOpen ? (
        <div className="fixed inset-0 z-20 flex bg-bg/80" role="presentation" onClick={() => setDeskOpen(false)}>
          <aside
            role="dialog"
            aria-label="Desk"
            className="desk-scroll ml-auto flex h-full w-full max-w-md flex-col gap-6 overflow-auto border-l border-line bg-bg px-4 py-4"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-medium tracking-widest text-brass uppercase">Desk</h2>
              <button type="button" onClick={() => setDeskOpen(false)} className="min-h-11 px-2 text-sm">
                Close
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button type="button" aria-pressed={searchOn} onClick={() => setSearchOn((value) => !value)} className={chip(searchOn)}>
                {searchOn ? "Wiki search on" : "Wiki search off"}
              </button>
              <button type="button" aria-pressed={bench} onClick={() => setBench((value) => !value)} className={chip(bench)}>
                {bench ? "Bench on" : "Bench off"}
              </button>
            </div>
            <p className="text-sm text-muted">Optional Wikipedia search shares the current query. Bench asks your other agents, then this one answers.</p>

            <div className="flex flex-wrap gap-2">
              {store.agents.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={item.id === agent.id}
                  onClick={() => {
                    patchStore({ currentId: item.id });
                    setTouched(false);
                  }}
                  className={"min-h-11 rounded-lg border px-3 text-sm " + (item.id === agent.id ? "border-brass bg-surface" : "border-line text-muted")}
                >
                  {item.name.trim() || stanceOf(item.stance).label}
                </button>
              ))}
              <button type="button" onClick={addAgent} className="min-h-11 rounded-lg border border-line px-3 text-sm text-muted">
                New agent
              </button>
            </div>

            <label className="text-sm font-medium" htmlFor="agent-name">
              Name
            </label>
            <input
              id="agent-name"
              value={agent.name}
              maxLength={48}
              placeholder={stanceOf(agent.stance).label}
              onChange={(event) => patchAgent({ name: event.target.value })}
              className="min-h-11 rounded-lg border border-line bg-surface px-3 text-sm"
            />

            <div className="grid gap-2">
              {STANCES.map((item) => {
                const Icon = ICONS[item.id];
                const on = agent.stance === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => {
                      const instructions = touched ? agent.instructions : item.instructions;
                      patchAgent({ stance: item.id, instructions });
                    }}
                    className={"flex min-h-11 items-start gap-2 rounded-lg border px-3 py-2 text-left " + (on ? "border-brass bg-surface" : "border-line")}
                  >
                    <Icon className="mt-0.5 size-4 shrink-0 text-brass" aria-hidden="true" />
                    <span>
                      <span className="block text-sm font-medium">{item.label}</span>
                      <span className="block text-sm text-muted">{item.blurb}</span>
                    </span>
                  </button>
                );
              })}
            </div>

            <label className="text-sm font-medium" htmlFor="book">
              Playbook
            </label>
            <select
              id="book"
              value={agent.playbook}
              onChange={(event) => patchAgent({ playbook: event.target.value as PlaybookId })}
              className="min-h-11 rounded-lg border border-line bg-surface px-3 text-sm"
            >
              {PLAYBOOKS.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>

            <fieldset>
              <legend className="text-sm font-medium">How readily it speaks</legend>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {(
                  [
                    ["quiet", "Quiet"],
                    ["normal", "Normal"],
                    ["active", "Active"],
                  ] as const
                ).map(([id, label]) => (
                  <button key={id} type="button" aria-pressed={agent.heat === id} onClick={() => patchAgent({ heat: id })} className={chip(agent.heat === id)}>
                    {label}
                  </button>
                ))}
              </div>
            </fieldset>

            <div className="flex items-center justify-between gap-2">
              <label className="text-sm font-medium" htmlFor="instructions">
                Instructions
              </label>
              <button
                type="button"
                className="min-h-11 text-sm text-brass"
                onClick={() => {
                  patchAgent({ instructions: stanceOf(agent.stance).instructions });
                  setTouched(false);
                }}
              >
                Reset
              </button>
            </div>
            <textarea
              id="instructions"
              value={agent.instructions}
              rows={5}
              maxLength={4000}
              onChange={(event) => {
                setTouched(true);
                patchAgent({ instructions: event.target.value });
              }}
              placeholder="What this agent is for."
              className="rounded-lg border border-line bg-surface px-3 py-3 text-sm leading-relaxed"
            />
            {store.agents.length > 1 ? (
              <button type="button" onClick={() => removeAgent(agent.id)} className="inline-flex min-h-11 items-center gap-2 text-sm text-muted">
                <Trash2 className="size-4" aria-hidden="true" />
                Remove this agent
              </button>
            ) : null}

            <Connection
              store={store}
              apiKey={key}
              onPreset={(preset) => {
                setKey("");
                const endpoint = endpointOf(preset);
                patchStore({
                  preset,
                  baseUrl: preset === "custom" ? store.baseUrl : endpoint.base,
                  model: preset === "custom" ? store.model : endpoint.model,
                });
              }}
              onBase={(baseUrl) => { setKey(""); patchStore({ baseUrl, preset: "custom" }); }}
              onModel={(model) => patchStore({ model })}
              onKey={remember}
            />

            <div className="rounded-card border border-line bg-surface p-4">
              <h2 className="text-sm font-medium">Take it anywhere</h2>
              <p className="mt-1 text-sm text-muted">The API key is never included. Room commands may contain room capabilities: keep them private.</p>
              <div className="mt-3 flex flex-col gap-2">
                <CopyButton id="prompt" label="Copy standing instructions" copied={copied} onClick={() => copyText("prompt", standingPrompt(agent))} />
                <CopyButton id="curl" label="Copy curl" copied={copied} onClick={() => copyText("curl", curlExport(agent, store.baseUrl, store.model))} />
                <button
                  type="button"
                  onClick={() => downloadJson(`${slug(agent.name || agent.stance)}.json`, agentFile(agent))}
                  className="min-h-11 rounded-lg border border-line px-3 text-left text-sm"
                >
                  Download agent.json
                </button>
              </div>
            </div>

            <Ledger
              items={thread.ledger}
              onAdd={(kind, text) => {
                setThread(thread.messages, applyLedger(thread.ledger, [{ kind, text }], []));
              }}
              onDrop={(id) => setThread(thread.messages, thread.ledger.filter((item) => item.id !== id))}
              onClear={() => setThread(thread.messages, [])}
            />

            <RoomCarry store={store} agent={agent} onRoom={(roomRaw) => patchStore({ roomRaw })} copyText={copyText} copied={copied} />
          </aside>
        </div>
      ) : null}
    </div>
  );
}

function Connection({
  store,
  apiKey,
  onPreset,
  onBase,
  onModel,
  onKey,
}: {
  store: DeskStore;
  apiKey: string;
  onPreset: (preset: EndpointId) => void;
  onBase: (base: string) => void;
  onModel: (model: string) => void;
  onKey: (key: string) => void;
}) {
  return (
    <div className="rounded-card border border-line bg-surface p-4">
      <h2 className="text-sm font-medium">Connection</h2>
      <p className="mt-2 text-sm text-muted">Connect your own compatible model. No shared credentials or server proxy.</p>
        <div className="mt-3 flex flex-col gap-2">
          <label className="text-sm text-muted" htmlFor="preset">
            Provider
          </label>
          <select
            id="preset"
            value={store.preset}
            onChange={(event) => onPreset(event.target.value as EndpointId)}
            className="min-h-11 rounded-lg border border-line bg-bg px-3 text-sm"
          >
            {ENDPOINTS.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
          <label className="text-sm text-muted" htmlFor="base">
            Base URL
          </label>
          <input
            id="base"
            value={store.baseUrl}
            onChange={(event) => onBase(event.target.value)}
            spellCheck={false}
            placeholder="https://api.example/v1"
            className="min-h-11 rounded-lg border border-line bg-bg px-3 font-mono text-sm"
          />
          <label className="text-sm text-muted" htmlFor="model">
            Model
          </label>
          <input
            id="model"
            value={store.model}
            onChange={(event) => onModel(event.target.value)}
            spellCheck={false}
            className="min-h-11 rounded-lg border border-line bg-bg px-3 font-mono text-sm"
          />
          <label className="text-sm text-muted" htmlFor="key">
            API key
          </label>
          <input
            id="key"
            type="password"
            value={apiKey}
            autoComplete="off"
            onChange={(event) => onKey(event.target.value)}
            className="min-h-11 rounded-lg border border-line bg-bg px-3 text-sm"
          />
          <p className="text-sm text-muted">
            {isDirectBase(store.baseUrl)
              ? "This address is on your device, so the browser calls it directly. The key, if any, never goes through this app. The model must be running and must allow this page."
              : "Calls go directly from your browser to the selected HTTPS provider. It must permit CORS. Keys are held in memory only; reload clears them."}
          </p>
        </div>
    </div>
  );
}

function Ledger({
  items,
  onAdd,
  onDrop,
  onClear,
}: {
  items: LedgerItem[];
  onAdd: (kind: LedgerItem["kind"], text: string) => void;
  onDrop: (id: string) => void;
  onClear: () => void;
}) {
  const [kind, setKind] = useState<LedgerItem["kind"]>("note");
  const [text, setText] = useState("");
  return (
    <div className="rounded-card border border-line bg-surface p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-medium">Ledger</h2>
        {items.length ? (
          <button type="button" onClick={onClear} className="min-h-11 text-sm text-muted">
            Clear
          </button>
        ) : null}
      </div>
      <p className="text-sm text-muted">Notes, decisions, and open questions. The agent updates this when it replies. You can too.</p>
      <form
        className="mt-2 flex flex-col gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          const next = text.trim().slice(0, 240);
          if (!next) return;
          onAdd(kind, next);
          setText("");
        }}
      >
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              ["note", "Note"],
              ["decision", "Decision"],
              ["question", "Question"],
            ] as const
          ).map(([id, label]) => (
            <button key={id} type="button" aria-pressed={kind === id} onClick={() => setKind(id)} className={chip(kind === id)}>
              {label}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <input
            value={text}
            onChange={(event) => setText(event.target.value)}
            maxLength={240}
            placeholder="Add to the ledger"
            className="min-h-11 flex-1 rounded-lg border border-line bg-bg px-3 text-sm"
          />
          <button type="submit" className="min-h-11 rounded-lg border border-line px-3 text-sm">
            Add
          </button>
        </div>
      </form>
      <ul className="mt-3 flex flex-col gap-2">
        {items.length === 0 ? <li className="text-sm text-muted">Empty.</li> : null}
        {items.map((item) => (
          <li key={item.id} className="flex items-start justify-between gap-2 rounded-lg border border-line bg-bg px-3 py-2">
            <span className="text-sm">
              <span className="font-mono text-xs text-brass">{item.kind}</span>
              <span className="mt-1 block">{item.text}</span>
            </span>
            <button type="button" onClick={() => onDrop(item.id)} className="min-h-11 text-sm text-muted" aria-label="Remove ledger item">
              Drop
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function RoomCarry({
  store,
  agent,
  onRoom,
  copyText,
  copied,
}: {
  store: DeskStore;
  agent: AgentDraft;
  onRoom: (value: string) => void;
  copyText: (id: string, text: string) => void;
  copied: string | null;
}) {
  const spec = useMemo(() => roomSpecFrom(agent, store.roomRaw), [agent, store.roomRaw]);
  const room = parseRoom(store.roomRaw);
  const sheet = room.ok ? renderSheet(spec, room.room) : null;
  const term = room.ok ? terminalScript(spec, room.room) : null;
  const block = hostBlock(spec);
  return (
    <details className="rounded-card border border-line bg-surface p-4">
      <summary className="min-h-11 cursor-pointer text-sm font-medium">Also: a QuantumOS room</summary>
      <p className="mt-2 text-sm leading-relaxed text-muted">
        Optional. The live agent above does not need a room or Claude. A room peer is a separate process from the public{" "}
        <a className="text-fg underline decoration-line underline-offset-2" href={REPO_URL} target="_blank" rel="noreferrer">
          quantum-os
        </a>{" "}
        repo. Stock roles travel. Custom instructions stay here unless you fork that repo.
      </p>
      <label className="mt-3 block text-sm text-muted" htmlFor="room">
        Room link
      </label>
      <textarea
        id="room"
        value={store.roomRaw}
        rows={2}
        onChange={(event) => onRoom(event.target.value)}
        placeholder="https://rhovision-org.github.io/quantum-os/#room=cap:room:…"
        className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 font-mono text-xs"
      />
      <a href={ROOM_HOME} target="_blank" rel="noreferrer" className="mt-2 inline-flex min-h-11 items-center text-sm text-brass">
        Open QuantumOS
      </a>
      {store.roomRaw.trim() && !room.ok ? <p className="text-sm text-clay">{room.reason}</p> : null}
      {sheet && term ? (
        <div className="mt-3 flex flex-col gap-2">
          <p className="text-sm text-muted">
            Role {roleOf(spec.role).label}, command {roleOf(spec.role).cmd}. {block}
          </p>
          <CopyButton id="term" label="Copy computer commands" copied={copied} onClick={() => copyText("term", term.script)} />
          <CopyButton id="start" label="Copy Render start command" copied={copied} onClick={() => copyText("start", sheet.start)} />
        </div>
      ) : null}
    </details>
  );
}

function CopyButton({
  id,
  label,
  copied,
  onClick,
}: {
  id: string;
  label: string;
  copied: string | null;
  onClick: () => void;
}) {
  return (
    <button type="button" onClick={onClick} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-line px-3 text-left text-sm">
      {copied === id ? <Check className="size-4 text-brass" aria-hidden="true" /> : <Copy className="size-4 text-muted" aria-hidden="true" />}
      {copied === id ? "Copied" : label}
    </button>
  );
}

function chip(on: boolean) {
  return "min-h-11 rounded-lg border px-2 text-sm " + (on ? "border-brass bg-bg text-fg" : "border-line text-muted");
}

function slug(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "agent";
}

function downloadJson(filename: string, text: string) {
  const blob = new Blob([text], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function Mark() {
  return (
    <svg width="36" height="36" viewBox="0 0 36 36" aria-hidden="true" className="shrink-0">
      <rect x="1" y="1" width="34" height="34" rx="8" className="fill-surface stroke-line" strokeWidth="1" />
      <path d="M8 27 18 7 28 27M13 20h10M18 7v20" className="fill-none stroke-brass" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

async function holdFile(file: File): Promise<Held> {
  const id = crypto.randomUUID();
  const name = (file.name || "file").slice(0, 80);
  if (file.size > 15_000_000) return { id, name, error: `${name} is over 15 MB` };
  if (file.type.startsWith("image/") || /\.(png|jpe?g|gif|webp)$/i.test(name)) {
    try {
      return { id, name, image: await shrinkImage(file) };
    } catch {
      return { id, name, error: `${name} could not be read` };
    }
  }
  try {
    const bytes = new Uint8Array(await file.slice(0, 1_500_000).arrayBuffer());
    const read = await readUpload(name, bytes);
    if ("error" in read) return { id, name, error: read.error };
    return { id, name, text: read.text };
  } catch {
    return { id, name, error: `${name} could not be read` };
  }
}

async function shrinkImage(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const max = 1024;
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas");
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.72);
}
