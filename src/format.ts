import type { HotspotReport } from "./hotspots.js";
import type { JavaProcess } from "./jvm.js";

function formatBytes(n: number): string {
  if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(2)} MiB`;
  if (n >= 1024) return `${(n / 1024).toFixed(1)} KiB`;
  return `${n} B`;
}

export type OutputFormat = "text" | "json" | "csv";

export function emitProcesses(
  procs: JavaProcess[],
  format: OutputFormat,
): void {
  if (format === "json") {
    console.log(JSON.stringify(procs, null, 2));
    return;
  }
  if (format === "csv") {
    console.log("pid,main_class,cmdline");
    for (const p of procs) {
      console.log(`${p.pid},${csv(p.mainClass)},"${csv(p.cmdline)}"`);
    }
    return;
  }
  for (const p of procs) {
    console.log(`${p.pid}\t${p.mainClass}\t${p.cmdline}`);
  }
}

export function emitHotspots(
  report: HotspotReport,
  format: OutputFormat,
): void {
  if (format === "json") {
    console.log(JSON.stringify(report, null, 2));
    return;
  }
  if (format === "csv") {
    console.log("section,rank,class_name,instances,bytes,pct_or_delta");
    for (const h of report.top_by_bytes) {
      console.log(
        `top,${h.rank_by_bytes},"${csv(h.class_name)}",${h.instances},${h.bytes},${h.pct_of_heap.toFixed(2)}`,
      );
    }
    for (const [i, g] of report.growers.entries()) {
      console.log(
        `growth,${i + 1},"${csv(g.class_name)}",${g.instances_now},${g.bytes_now},${g.delta_bytes}`,
      );
    }
    return;
  }
  console.log(
    `Hotspots — total ${formatBytes(report.total_bytes)} (${report.total_instances} instances)`,
  );
  for (const h of report.top_by_bytes) {
    console.log(
      `${h.rank_by_bytes}. ${formatBytes(h.bytes)} (${h.pct_of_heap.toFixed(1)}%)  ${h.class_name}`,
    );
  }
  if (report.growers.length) {
    console.log("\nGrowers:");
    for (const g of report.growers) {
      console.log(
        `  Δ ${g.delta_bytes >= 0 ? "+" : ""}${formatBytes(Math.abs(g.delta_bytes))}  ${g.class_name}`,
      );
    }
  }
}

function csv(s: string): string {
  return s.replace(/"/g, '""');
}

export function parseDuration(s: string): number {
  const t = s.trim();
  if (t.endsWith("ms")) return Number.parseInt(t.slice(0, -2), 10);
  if (t.endsWith("s")) return Number.parseInt(t.slice(0, -1), 10) * 1000;
  return Number.parseInt(t, 10) * 1000;
}