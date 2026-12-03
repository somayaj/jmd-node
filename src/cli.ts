#!/usr/bin/env node
import { Command } from "commander";

import { runAgentLoop } from "./agent.js";
import { emitHotspots, emitProcesses, parseDuration } from "./format.js";
import type { OutputFormat } from "./format.js";
import { fromSnapshot } from "./hotspots.js";
import {
  classHistogram,
  heapDump,
  heapInfo,
  listProcesses,
  resolveJcmd,
} from "./jvm.js";
import { startServer } from "./server.js";

function jcmdFrom(cmd: Command): string {
  const root = cmd.parent ?? cmd;
  return resolveJcmd(root.opts().jcmd as string | undefined);
}

function parseIntArg(v: string): number {
  const n = Number.parseInt(v, 10);
  if (Number.isNaN(n)) throw new Error(`invalid pid: ${v}`);
  return n;
}

const program = new Command()
  .name("jmd")
  .description("JVM memory agent via jcmd — hotspots & web dashboard")
  .option("--jcmd <path>", "path to jcmd binary");

program
  .command("list")
  .option("--format <fmt>", "text|json|csv", "text")
  .action(async (_args, _opts, cmd) => {
    const procs = await listProcesses(jcmdFrom(cmd));
    emitProcesses(procs, cmd.opts().format as OutputFormat);
  });

program
  .command("heap-info <pid>")
  .action(async (pid: string, _opts, cmd) => {
    const jcmd = jcmdFrom(cmd);
    console.log(await heapInfo(jcmd, parseIntArg(pid)));
  });

program
  .command("histogram <pid>")
  .option("--format <fmt>", "text|json", "text")
  .action(async (pid: string, _opts, cmd) => {
    const jcmd = jcmdFrom(cmd);
    const snap = await classHistogram(jcmd, parseIntArg(pid));
    if (cmd.opts().format === "json") {
      console.log(JSON.stringify(snap, null, 2));
    } else {
      for (const e of snap.entries.slice(0, 50)) {
        console.log(`${e.rank}\t${e.instances}\t${e.bytes}\t${e.className}`);
      }
    }
  });

program
  .command("hotspots <pid>")
  .option("--top <n>", "classes to show", "25")
  .option("--format <fmt>", "text|json|csv", "text")
  .action(async (pid: string, _opts, cmd) => {
    const jcmd = jcmdFrom(cmd);
    const snap = await classHistogram(jcmd, parseIntArg(pid));
    const report = fromSnapshot(snap, Number(cmd.opts().top));
    emitHotspots(report, cmd.opts().format as OutputFormat);
  });

program
  .command("agent <pid>")
  .option("--interval <dur>", "sample interval", "5s")
  .option("--top <n>", "classes to show", "25")
  .option("--samples <n>", "stop after N samples")
  .option("--format <fmt>", "text|json|csv", "text")
  .action(async (pid: string, _opts, cmd) => {
    const jcmd = jcmdFrom(cmd);
    const target = parseIntArg(pid);
    const top = Number(cmd.opts().top);
    const intervalMs = parseDuration(cmd.opts().interval);
    const samples = cmd.opts().samples
      ? Number(cmd.opts().samples)
      : undefined;
    const format = cmd.opts().format as OutputFormat;

    await runAgentLoop(jcmd, target, intervalMs, top, samples, (tick, report) => {
      if (format === "text") {
        console.clear();
        console.error(`jmd agent | pid=${target} | sample #${tick}`);
      }
      emitHotspots(report, format);
    });
  });

program
  .command("dump <pid>")
  .requiredOption("-o, --output <path>", "output .hprof path")
  .option("--all", "include unreachable objects")
  .action(async (pid: string, _opts, cmd) => {
    const jcmd = jcmdFrom(cmd);
    const out = cmd.opts().output as string;
    await heapDump(
      jcmd,
      parseIntArg(pid),
      out,
      Boolean(cmd.opts().all),
    );
    console.error(`heap dump written to ${out}`);
  });

program
  .command("serve <pid>")
  .option("--port <port>", "HTTP port", "3030")
  .option("--interval <dur>", "sample interval", "5s")
  .option("--top <n>", "classes to show", "20")
  .action(async (pid: string, _opts, cmd) => {
    const jcmd = jcmdFrom(cmd);
    await startServer({
      jcmd,
      pid: parseIntArg(pid),
      port: Number(cmd.opts().port),
      intervalMs: parseDuration(cmd.opts().interval),
      top: Number(cmd.opts().top),
    });
  });

program.parseAsync(process.argv).catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});