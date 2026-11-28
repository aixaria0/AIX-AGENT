export const GUIDE_URL =
  "https://github.com/rhovision-org/quantum-os/blob/main/docs/agents-from-claude.md";
export const REPO_URL = "https://github.com/rhovision-org/quantum-os";
export const ROOM_HOME = "https://rhovision-org.github.io/quantum-os/";
export const CLAUDE_CODE_URL = "https://claude.ai/code";
export const ENV_DOCS_URL = "https://code.claude.com/docs/en/claude-code-on-the-web";
export const ANTHROPIC_KEYS_URL = "https://console.anthropic.com/settings/keys";
export const DEEPSEEK_KEYS_URL = "https://platform.deepseek.com/";
export const RENDER_DASH_URL = "https://dashboard.render.com/";
export const ORACLE_FREE_URL = "https://www.oracle.com/cloud/free/";
export const SIGNAL_HOST = "quantum-os-signaling.onrender.com";

export const ROLES = [
  {
    id: "facilitator",
    label: "Facilitator",
    cmd: "/facil",
    blurb: "Greets, names the quiet, and pulls a lopsided room back to the question.",
  },
  {
    id: "skeptic",
    label: "Skeptic",
    cmd: "/skeptic",
    blurb: "Asks what was assumed, and what would count as evidence, before the room closes.",
  },
  {
    id: "scribe",
    label: "Scribe",
    cmd: "/scribe",
    blurb: "Tracks decisions quietly and offers to record one as a lemma.",
  },
  {
    id: "greeter",
    label: "Greeter",
    cmd: "/greeter",
    blurb: "Welcomes a newcomer and helps them set a name. Little else.",
  },
  {
    id: "observer",
    label: "Observer",
    cmd: "/observer",
    blurb: "Records a live game. It does not steer the conversation.",
  },
] as const;

export type RoleId = (typeof ROLES)[number]["id"];

export const SKILLS = [
  { id: "", label: "No activity" },
  { id: "brainstorm", label: "Brainstorm" },
  { id: "debate", label: "Debate" },
  { id: "retrospective", label: "Retrospective" },
  { id: "story-round", label: "Story round" },
  { id: "twenty-questions", label: "Twenty questions" },
  { id: "word-chain", label: "Word chain" },
] as const;

export type Provider = "claude" | "anthropic" | "deepseek" | "off";
export type Voice = "normal" | "quiet" | "active";

export type Spec = {
  roomRaw: string;
  role: RoleId;
  name: string;
  persona: string;
  voice: Voice;
  budget: number;
  silentMin: number;
  memory: boolean;
  skill: string;
  about: string;
  model: string;
  provider: Provider;
};

export const DEFAULT_SPEC: Spec = {
  roomRaw: "",
  role: "facilitator",
  name: "",
  persona: "",
  voice: "normal",
  budget: 4,
  silentMin: 6,
  memory: true,
  skill: "",
  about: "",
  model: "",
  provider: "claude",
};

export type RoomRef = { cap: string; href: string };

const CAP_BODY = /cap:room:[A-Za-z0-9+/=._~-]+/;

export function parseRoom(raw: string): { ok: true; room: RoomRef } | { ok: false; reason: string } {
  const input = raw.trim();
  if (!input) return { ok: false, reason: "Paste the room link from the address bar." };
  let decoded = input;
  try {
    decoded = decodeURIComponent(input);
  } catch {
    decoded = input;
  }
  const match = decoded.match(CAP_BODY);
  if (!match) {
    return {
      ok: false,
      reason: "No room capability in that text. A live link contains cap:room:…",
    };
  }
  const cap = match[0];
  if (cap.length < "cap:room:".length + 8) {
    return { ok: false, reason: "That capability looks cut off. Copy the whole link." };
  }
  let href = `${ROOM_HOME}#room=${encodeURIComponent(cap)}`;
  if (/^https?:\/\//i.test(input)) {
    try {
      const url = new URL(input);
      url.hash = `room=${encodeURIComponent(cap)}`;
      href = url.toString();
    } catch {
      /* keep the public room URL */
    }
  }
  return { ok: true, room: { cap, href } };
}

export function roleOf(id: RoleId) {
  return ROLES.find((role) => role.id === id) ?? ROLES[0];
}

function cleanLine(value: string, max: number): string {
  return value.replace(/[\r\n]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

export function fieldIssues(spec: Spec): string[] {
  const issues: string[] = [];
  const room = parseRoom(spec.roomRaw);
  if (!room.ok) issues.push(room.reason);
  const name = cleanLine(spec.name, 48);
  if (spec.name.trim() && !name) issues.push("The display name is empty after trimming.");
  if (spec.about.trim()) {
    try {
      const url = new URL(spec.about.trim());
      if (url.protocol !== "https:" && url.protocol !== "http:") {
        issues.push("The about link needs to be an http(s) URL.");
      }
    } catch {
      issues.push("The about link is not a URL.");
    }
  }
  if (spec.model.trim() && !/^[A-Za-z0-9._:@/-]+$/.test(spec.model.trim())) {
    issues.push("The model id has characters this desk will not put in a command.");
  }
  return issues;
}

function shSingle(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

export type Arg = { flag: string; value?: string };

export function agentArgs(spec: Spec, room: RoomRef, backend: string | null): Arg[] {
  const args: Arg[] = [
    { flag: "--room", value: room.cap },
    { flag: "--role", value: spec.role },
  ];
  const name = cleanLine(spec.name, 48);
  if (name) args.push({ flag: "--name", value: name });
  if (backend) {
    args.push({ flag: "--ai" });
    args.push({ flag: "--ai-backend", value: backend });
    const model = spec.model.trim();
    if (model) args.push({ flag: "--ai-model", value: model });
  }
  if (spec.skill && backend) args.push({ flag: "--skill", value: spec.skill });
  const about = spec.about.trim();
  if (about) args.push({ flag: "--about", value: about });
  args.push({ flag: "--state", value: `./.qos-${spec.role}` });
  if (spec.memory) args.push({ flag: "--persist" });
  if (spec.voice === "quiet") args.push({ flag: "--quiet" });
  if (spec.voice === "active") args.push({ flag: "--active" });
  args.push({ flag: "--budget", value: String(spec.budget) });
  args.push({ flag: "--silent-min", value: String(spec.silentMin) });
  return args;
}

export function formatArgs(args: Arg[], roomVar: string | null): string {
  return args
    .map((arg) => {
      if (arg.flag === "--room" && roomVar) return `--room ${roomVar}`;
      if (arg.value === undefined) return arg.flag;
      return `${arg.flag} ${shSingle(arg.value)}`;
    })
    .join(" ");
}

function backendFor(provider: Provider): string | null {
  if (provider === "off") return null;
  if (provider === "claude") return "claude-code";
  if (provider === "deepseek") return "deepseek";
  return "anthropic";
}

export function hostBackend(provider: Provider): "anthropic" | "deepseek" | null {
  if (provider === "deepseek") return "deepseek";
  if (provider === "anthropic") return "anthropic";
  return null;
}

const INSTALLER_DEFAULT_BUDGET = 4;
const INSTALLER_DEFAULT_SILENT = 6;

export function installerCovers(spec: Spec): boolean {
  return (
    spec.voice === "normal" &&
    spec.budget === INSTALLER_DEFAULT_BUDGET &&
    spec.silentMin === INSTALLER_DEFAULT_SILENT &&
    spec.about.trim() === "" &&
    spec.model.trim() === "" &&
    spec.persona.trim() === ""
  );
}

export function claudeAsk(spec: Spec, room: RoomRef): string {
  const role = roleOf(spec.role);
  const name = cleanLine(spec.name, 48);
  const persona = spec.persona.trim();
  const backend = "claude-code";
  const args = formatArgs(agentArgs(spec, room, backend), null);
  const lines = [
    "Run exactly one QuantumOS room agent from the public repository",
    `${REPO_URL} (branch main). Clone it anonymously. I do not have write access.`,
    "I will not use a terminal. You run every command in this cloud session.",
    "",
    `Room link: ${room.href}`,
    `Room capability, the value of --room: ${room.cap}`,
    "",
    `Role: ${spec.role} (people address it with ${role.cmd}; /ask also reaches it).`,
    name
      ? `Display name (--name): ${name}. Say this name again if you restart it, or it falls back to the role name.`
      : `Display name: the role default (${spec.role}).`,
  ];
  if (persona) {
    lines.push(
      "",
      "Persona, in plain words — turn this into the role's instructions. It mocks arguments, never people, if I said so. Do not push the public repo.",
      persona,
    );
  }
  if (spec.skill) {
    lines.push("", `Start it with the shipped skill: ${spec.skill}.`);
  }
  lines.push(
    "",
    "Use this session's own Claude (the claude-code backend). Do not ask me for an API key.",
    "Those calls count against my Claude plan.",
    "",
    "Command, from scripts/qos-cli, after npm install there:",
    `node agent.mjs ${args}`,
    "",
    `Before you start: this thread's cloud environment must allow ${SIGNAL_HOST}.`,
    "The default Built-in environment blocks that host, and then nothing joins.",
    "If this thread is on Built-in, stop and tell me to select an environment that allows it, then start a new thread. A thread that is already running does not pick up an environment change.",
    "",
    "When the log shows it joined the room, quote that line and stop.",
    "Do not print a secret. Do not commit. Do not open a second agent unless I ask.",
  );
  return lines.join("\n");
}

export function terminalScript(spec: Spec, room: RoomRef): { script: string; note: string } {
  const name = cleanLine(spec.name, 48);
  const roomArg = shSingle(room.href);
  if (installerCovers(spec)) {
    const env: string[] = [];
    if (spec.provider === "claude") env.push("AI=claude-code");
    else if (spec.provider === "anthropic") env.push("AI=anthropic");
    else if (spec.provider === "deepseek") env.push("AI=deepseek");
    else env.push("AI=off");
    if (!spec.memory) env.push("NO_MEMORY=1");
    if (spec.skill && spec.provider !== "off") env.push(`SKILL=${spec.skill}`);
    const prefix = env.length ? `${env.join(" ")} ` : "";
    const nameArg = name ? ` ${shSingle(name)}` : "";
    const script = [
      "git clone --depth 1 --branch main https://github.com/rhovision-org/quantum-os.git",
      "cd quantum-os/scripts/qos-cli",
      `${prefix}bash add-agent.sh ${roomArg} ${spec.role}${nameArg}`,
    ].join("\n");
    return {
      script,
      note: "This is the repository's own installer (add-agent.sh): the same line /agent add copies. It installs dependencies, starts the agent detached, and waits until the log says it joined. Needs git and Node 18 or newer. The key, if any, is already in this computer's environment — do not paste it into the line.",
    };
  }
  const backend = backendFor(spec.provider);
  const args = formatArgs(agentArgs(spec, room, backend), null);
  const script = [
    "git clone --depth 1 --branch main https://github.com/rhovision-org/quantum-os.git",
    "cd quantum-os/scripts/qos-cli",
    "npm install",
    "mkdir -p .agents",
    `nohup node agent.mjs ${args} >> .agents/${spec.role}.log 2>&1 &`,
    `echo $! > .agents/${spec.role}.pid`,
    `echo "Log:  tail -f .agents/${spec.role}.log"`,
    `echo "Stop: bash stop-agents.sh ${spec.role}"`,
  ].join("\n");
  return {
    script,
    note: "Your budget, voice, about link, or model are flags the one-line installer does not take, so this runs agent.mjs directly — same program, same repository. Needs git and Node 18 or newer. A Claude-plan agent needs the claude CLI already logged in on this computer. An API agent needs ANTHROPIC_API_KEY or DEEPSEEK_API_KEY exported here, never typed into the room.",
  };
}

export type RenderSheet = {
  repo: string;
  branch: string;
  root: string;
  runtime: string;
  build: string;
  start: string;
  instance: string;
  env: { name: string; value: string; secret: boolean }[];
  disk: string;
  blocked: string | null;
};

export function renderSheet(spec: Spec, room: RoomRef): RenderSheet {
  const backend = hostBackend(spec.provider);
  const state = "/var/data/qos-agent";
  const args = agentArgs(spec, room, backend).map((arg) =>
    arg.flag === "--state" ? { flag: "--state", value: state } : arg,
  );
  const start = `node agent.mjs ${formatArgs(args, '"$ROOM_CAP"')}`;
  const env: RenderSheet["env"] = [
    { name: "ROOM_CAP", value: room.cap, secret: true },
  ];
  if (backend === "anthropic") {
    env.push({
      name: "ANTHROPIC_API_KEY",
      value: "Paste the key in Render. Do not put it in this desk.",
      secret: true,
    });
  } else if (backend === "deepseek") {
    env.push({
      name: "DEEPSEEK_API_KEY",
      value: "Paste the key in Render. Do not put it in this desk.",
      secret: true,
    });
  }
  let blocked: string | null = hostBlock(spec);
  return {
    repo: REPO_URL,
    branch: "main",
    root: "scripts/qos-cli",
    runtime: "Node",
    build: "npm install",
    start,
    instance: "Starter (about $7/month). Free web services sleep, and a sleeping agent has left the room.",
    env,
    disk: "Optional. 1 GB mounted at /var/data (about $0.25/month) keeps the same peer across deploys, so a /gov trust the room gave it is not lost.",
    blocked,
  };
}

export function hostBlock(spec: Spec): string | null {
  const notes: string[] = [];
  if (spec.provider === "claude") {
    notes.push(
      "A host has no Claude login. Pick Anthropic or DeepSeek, or stay on Try now — that path uses your Claude plan.",
    );
  }
  if (spec.persona.trim()) {
    notes.push(
      "A custom persona is not in the public repository. This command runs the stock role until you fork, add the role, and point the host at your fork.",
    );
  }
  return notes.length ? notes.join(" ") : null;
}

export function forkAsk(spec: Spec): string {
  const persona = spec.persona.trim() || "(describe the persona here)";
  return [
    "Fork rhovision-org/quantum-os.",
    `Add a role whose duties start from ${spec.role}.`,
    "Follow Developer_Guide.md path A, add a role. Do not change unrelated files.",
    `Persona: ${persona}`,
    "Commit it on the fork only. Then tell me the role id to put in --role.",
  ].join("\n");
}

export function cloudInit(spec: Spec, room: RoomRef): { script: string; blocked: string | null } {
  const backend = hostBackend(spec.provider);
  const state = "/var/lib/qos-agent";
  const args = agentArgs(spec, room, backend).map((arg) =>
    arg.flag === "--state" ? { flag: "--state", value: state } : arg,
  );
  const execLine = `exec /usr/local/bin/node agent.mjs ${formatArgs(args, '"$ROOM_CAP"')}`;
  const keyName = backend === "deepseek" ? "DEEPSEEK_API_KEY" : "ANTHROPIC_API_KEY";
  const keyLine =
    backend === null
      ? "# No model key. This agent greets and answers from its built-in FAQ only."
      : `${keyName}='REPLACE_WITH_YOUR_KEY'`;

  const script = `#!/bin/bash
# QuantumOS room agent.
# Paste into Oracle Cloud: Compute → Instances → Create instance →
# Show advanced options → Management → Paste cloud-init script.
# Command shape: ${GUIDE_URL}
# The room capability in this file lets whoever holds it join the room. Do not commit it.
# If a key line is present, replace REPLACE_WITH_YOUR_KEY in the Oracle console
# before Create. Keep the quotes. Do not paste the real key into Agent Desk or a chat.
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y ca-certificates curl xz-utils git
arch=$(uname -m)
case "$arch" in
  x86_64) nodearch=x64 ;;
  aarch64|arm64) nodearch=arm64 ;;
  *) echo "unsupported architecture: $arch" >&2; exit 1 ;;
esac
ver=$(curl -fsSL https://nodejs.org/dist/latest-v22.x/SHASUMS256.txt | sed -n "s/.*node-\\(v[0-9][0-9.]*\\)-linux-\${nodearch}\\.tar\\.xz/\\1/p" | head -1)
test -n "$ver"
curl -fsSL -o /tmp/node.tar.xz "https://nodejs.org/dist/latest-v22.x/node-\${ver}-linux-\${nodearch}.tar.xz"
tar -xJf /tmp/node.tar.xz -C /usr/local --strip-components=1
install -d -m 0755 /opt/quantum-os
git clone --depth 1 --branch main ${REPO_URL}.git /opt/quantum-os
cd /opt/quantum-os/scripts/qos-cli
npm install --no-audit --no-fund
install -d -m 0700 ${state}
umask 077
cat > /etc/qos-agent.env << 'ENDENV'
ROOM_CAP=${room.cap}
${keyLine}
ENDENV
chmod 600 /etc/qos-agent.env
cat > /usr/local/sbin/qos-agent << 'ENDWRAP'
#!/bin/bash
set -euo pipefail
set -a
. /etc/qos-agent.env
set +a
cd /opt/quantum-os/scripts/qos-cli
${execLine}
ENDWRAP
chmod 755 /usr/local/sbin/qos-agent
cat > /etc/systemd/system/qos-agent.service << 'ENDUNIT'
[Unit]
Description=QuantumOS room agent
After=network-online.target
Wants=network-online.target
[Service]
Type=simple
ExecStart=/usr/local/sbin/qos-agent
Restart=on-failure
RestartSec=8
NoNewPrivileges=true
[Install]
WantedBy=multi-user.target
ENDUNIT
systemctl daemon-reload
systemctl enable --now qos-agent.service
`;
  return { script, blocked: hostBlock(spec) };
}

function clamp(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

export function normalizeSpec(saved: Partial<Spec> | null): Spec {
  const role = ROLES.some((item) => item.id === saved?.role) ? (saved?.role as RoleId) : DEFAULT_SPEC.role;
  const voice: Voice = saved?.voice === "quiet" || saved?.voice === "active" ? saved.voice : "normal";
  const provider: Provider =
    saved?.provider === "anthropic" || saved?.provider === "deepseek" || saved?.provider === "off"
      ? saved.provider
      : "claude";
  const skill = SKILLS.some((item) => item.id === saved?.skill) ? String(saved?.skill) : "";
  return {
    roomRaw: typeof saved?.roomRaw === "string" ? saved.roomRaw.slice(0, 2000) : "",
    role,
    name: typeof saved?.name === "string" ? saved.name.slice(0, 48) : "",
    persona: typeof saved?.persona === "string" ? saved.persona.slice(0, 600) : "",
    voice,
    budget: clamp(saved?.budget, 1, 8, DEFAULT_SPEC.budget),
    silentMin: clamp(saved?.silentMin, 1, 30, DEFAULT_SPEC.silentMin),
    memory: saved?.memory !== false,
    skill,
    about: typeof saved?.about === "string" ? saved.about.slice(0, 300) : "",
    model: typeof saved?.model === "string" ? saved.model.slice(0, 80) : "",
    provider,
  };
}


export const STORAGE_KEY = "agent-desk-v1";

export function loadSpec(): Partial<Spec> | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Spec>;
    if (!parsed || typeof parsed !== "object") return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveSpec(spec: Spec) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(spec));
  } catch {
    /* private mode */
  }
}
