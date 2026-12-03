import { execFile, spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";

import { type ClassHistogram, parseClassHistogram } from "./histogram.js";

const execFileAsync = promisify(execFile);

export interface JavaProcess {
  pid: number;
  mainClass: string;
  cmdline: string;
}

export function resolveJcmd(explicit?: string): string {
  if (explicit) {
    if (fs.existsSync(explicit)) return explicit;
    throw new Error(`jcmd not found at ${explicit}`);
  }
  const home = process.env.JAVA_HOME;
  if (home) {
    const candidate = path.join(home, "bin", "jcmd");
    if (fs.existsSync(candidate)) return candidate;
  }
  return "jcmd";
}

function parseJcmdListLine(line: string): JavaProcess | null {
  const parts = line.trim().split(/ (.+)/);
  const pid = Number.parseInt(parts[0] ?? "", 10);
  if (Number.isNaN(pid)) return null;
  const rest = (parts[1] ?? "").trim();
  const space = rest.indexOf(" ");
  const main =
    space === -1 ? rest : rest.slice(0, space);
  const cmd = rest.slice(space + 1).trim().replace(/^"|"$/g, "");
  return {
    pid,
    mainClass: main,
    cmdline: cmd || main,
  };
}

export async function listProcesses(jcmd: string): Promise<JavaProcess[]> {
  const { stdout } = await execFileAsync(jcmd, ["-l"]);
  const out: JavaProcess[] = [];
  for (const line of stdout.split("\n")) {
    const p = parseJcmdListLine(line);
    if (p) out.push(p);
  }
  return out;
}

async function runJcmd(
  jcmd: string,
  pid: number,
  args: string[],
): Promise<string> {
  const full = [String(pid), ...args];
  try {
    const { stdout, stderr } = await execFileAsync(jcmd, full);
    return stdout || stderr;
  } catch (err: unknown) {
    const e = err as { stderr?: string; message?: string };
    throw new Error(
      `jcmd ${args.join(" ")} failed: ${e.stderr ?? e.message ?? String(err)}`,
    );
  }
}

export async function heapInfo(jcmd: string, pid: number): Promise<string> {
  return runJcmd(jcmd, pid, ["GC.heap_info"]);
}

export async function classHistogram(
  jcmd: string,
  pid: number,
  all = false,
): Promise<ClassHistogram> {
  const args = all
    ? ["GC.class_histogram", "-all"]
    : ["GC.class_histogram"];
  const raw = await runJcmd(jcmd, pid, args);
  return parseClassHistogram(pid, raw);
}

export async function heapDump(
  jcmd: string,
  pid: number,
  output: string,
  all = false,
): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const args = [String(pid), "GC.heap_dump", ...(all ? ["-all"] : []), output];
    const child = spawn(jcmd, args, { stdio: "inherit" });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`GC.heap_dump exited with code ${code}`));
    });
  });
}