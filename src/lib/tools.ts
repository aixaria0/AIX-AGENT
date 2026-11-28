export type ToolName = "calc" | "time" | "units" | "json";

const ALIAS: Record<string, string> = {
  meter: "m",
  meters: "m",
  metre: "m",
  metres: "m",
  kilometer: "km",
  kilometers: "km",
  kilometre: "km",
  kilometres: "km",
  centimeter: "cm",
  centimeters: "cm",
  mile: "mi",
  miles: "mi",
  foot: "ft",
  feet: "ft",
  inch: "in",
  inches: "in",
  kilogram: "kg",
  kilograms: "kg",
  gram: "g",
  grams: "g",
  pound: "lb",
  pounds: "lb",
  ounce: "oz",
  ounces: "oz",
  second: "s",
  seconds: "s",
  minute: "min",
  minutes: "min",
  hour: "h",
  hours: "h",
  liter: "l",
  liters: "l",
  litre: "l",
  litres: "l",
  milliliter: "ml",
  milliliters: "ml",
  gallon: "gal",
  gallons: "gal",
  celsius: "c",
  fahrenheit: "f",
  kelvin: "k",
};

const LENGTH: Record<string, number> = { m: 1, km: 1000, cm: 0.01, mm: 0.001, mi: 1609.344, ft: 0.3048, in: 0.0254 };
const MASS: Record<string, number> = { kg: 1000, g: 1, lb: 453.59237, oz: 28.349523125 };
const TIME: Record<string, number> = { s: 1, min: 60, h: 3600, d: 86400 };
const VOLUME: Record<string, number> = { l: 1, ml: 0.001, gal: 3.785411784 };

export function runTool(name: string, input: string): string {
  const tool = name.toLowerCase();
  if (tool === "calc") return formatNum(calc(input));
  if (tool === "time") return clock(input);
  if (tool === "units") return units(input);
  if (tool === "json") return outlineJson(input);
  return "Unknown tool. This desk runs calc, time, units, and json. Search and links run before the answer.";
}

export function runNeeds(needs: { tool: string; input: string }[]): string {
  return needs
    .slice(0, 4)
    .map((need) => {
      try {
        return `${need.tool}: ${runTool(need.tool, need.input)}`;
      } catch (error) {
        return `${need.tool}: ${error instanceof Error ? error.message : "failed"}`;
      }
    })
    .join("\n");
}

/** Run a message that is only a tool call. Returns null when a model should answer. */
export function soloTool(text: string): string | null {
  const trimmed = text.trim();
  const marked = /^(calc|time|units|json)\s*:\s*([\s\S]+)$/i.exec(trimmed);
  if (marked) {
    try {
      return runTool(marked[1].toLowerCase(), marked[2].trim());
    } catch (error) {
      return error instanceof Error ? error.message : "That tool failed.";
    }
  }
  const math = trimmed.replace(/^=\s*/, "");
  if (/^[\d\s+\-*/%^().]+$/.test(math) && /[+\-*/^]/.test(math)) {
    try {
      return formatNum(calc(math));
    } catch {
      return null;
    }
  }
  return null;
}

export function prefetchTools(text: string): string {
  const lines: string[] = [];
  for (const match of text.matchAll(/^(calc|time|units|json)\s*:\s*(.+)$/gim)) {
    try {
      lines.push(`${match[1].toLowerCase()}: ${runTool(match[1].toLowerCase(), match[2].trim())}`);
    } catch (error) {
      lines.push(`${match[1].toLowerCase()}: ${error instanceof Error ? error.message : "failed"}`);
    }
  }
  return lines.length ? `Exact tool results:\n${lines.join("\n")}` : "";
}

function calc(input: string): number {
  const source = input.replace(/\s+/g, "");
  if (!source || source.length > 200) throw new Error("That expression is empty or too long.");
  let index = 0;
  const peek = () => source[index] ?? "";
  function add(): number {
    let left = mul();
    while (peek() === "+" || peek() === "-") {
      const op = source[index++];
      const right = mul();
      left = op === "+" ? left + right : left - right;
    }
    return left;
  }
  function mul(): number {
    let left = pow();
    while (peek() === "*" || peek() === "/" || peek() === "%") {
      const op = source[index++];
      const right = pow();
      if ((op === "/" || op === "%") && right === 0) throw new Error("Cannot divide by zero.");
      left = op === "*" ? left * right : op === "/" ? left / right : left % right;
    }
    return left;
  }
  function pow(): number {
    const left = unary();
    if (peek() === "^") {
      index += 1;
      return left ** pow();
    }
    return left;
  }
  function unary(): number {
    if (peek() === "-") {
      index += 1;
      return -unary();
    }
    if (peek() === "+") {
      index += 1;
      return unary();
    }
    return primary();
  }
  function primary(): number {
    if (peek() === "(") {
      index += 1;
      const value = add();
      if (peek() !== ")") throw new Error("Missing a closing parenthesis.");
      index += 1;
      return value;
    }
    const start = index;
    if (peek() === ".") index += 1;
    while (/[0-9.]/.test(peek())) index += 1;
    if (start === index) throw new Error("Expected a number.");
    const value = Number(source.slice(start, index));
    if (!Number.isFinite(value)) throw new Error("That number is not usable.");
    return value;
  }
  const value = add();
  if (index !== source.length) throw new Error("Could not read the whole expression.");
  if (!Number.isFinite(value)) throw new Error("That did not come out as a finite number.");
  return value;
}

function clock(input: string): string {
  const zone = input.trim() && input.trim().toLowerCase() !== "now" ? input.trim() : "UTC";
  if (!/^[A-Za-z0-9_+\-/]+$/.test(zone) || zone.length > 64) throw new Error("Give an IANA timezone, such as Asia/Tehran, or UTC.");
  try {
    return new Intl.DateTimeFormat("en-GB", { timeZone: zone, dateStyle: "full", timeStyle: "long" }).format(new Date());
  } catch {
    throw new Error(`Unknown timezone “${zone}”.`);
  }
}

function units(input: string): string {
  const match = /^\s*(-?\d+(?:\.\d+)?)\s*([a-zA-Z]+)\s+(?:to|in)\s+([a-zA-Z]+)\s*$/i.exec(input.trim());
  if (!match) throw new Error("Write a conversion like 10 km to mi.");
  const value = Number(match[1]);
  const from = canonical(match[2]);
  const to = canonical(match[3]);
  if (isTemp(from) || isTemp(to)) {
    if (!isTemp(from) || !isTemp(to)) throw new Error("Temperature only converts among C, F, and K.");
    return `${formatNum(value)} ${label(from)} = ${formatNum(temp(value, from, to))} ${label(to)}`;
  }
  const table = [LENGTH, MASS, TIME, VOLUME].find((item) => from in item && to in item);
  if (!table) throw new Error("Those units are not in the same family. Length, mass, time, volume, and temperature are.");
  const base = value * table[from];
  return `${formatNum(value)} ${from} = ${formatNum(base / table[to])} ${to}`;
}

function canonical(unit: string): string {
  const key = unit.toLowerCase();
  return ALIAS[key] ?? key;
}

function isTemp(unit: string): boolean {
  return unit === "c" || unit === "f" || unit === "k";
}

function label(unit: string): string {
  if (unit === "c") return "C";
  if (unit === "f") return "F";
  return "K";
}

function temp(value: number, from: string, to: string): number {
  const celsius = from === "c" ? value : from === "f" ? ((value - 32) * 5) / 9 : value - 273.15;
  if (to === "c") return celsius;
  if (to === "f") return (celsius * 9) / 5 + 32;
  return celsius + 273.15;
}

function outlineJson(input: string): string {
  let data: unknown;
  try {
    data = JSON.parse(input);
  } catch {
    throw new Error("That is not JSON.");
  }
  return outline(data, 0).slice(0, 2000);
}

function outline(value: unknown, depth: number): string {
  if (depth > 3) return "…";
  if (Array.isArray(value)) {
    const inner = value.slice(0, 6).map((item) => outline(item, depth + 1)).join("; ");
    return `array(${value.length})${inner ? ` [${inner}]` : ""}`;
  }
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>).slice(0, 12);
    return entries.map(([key, item]) => `${key}: ${outline(item, depth + 1)}`).join(", ");
  }
  if (typeof value === "string") return `string(${Math.min(value.length, 80)})`;
  return typeof value;
}

function formatNum(value: number): string {
  if (!Number.isFinite(value)) return "not a finite number";
  const rounded = Math.round(value * 1e6) / 1e6;
  return String(rounded);
}
