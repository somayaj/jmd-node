import type { ClassHistogram } from "./histogram.js";
import {
  fromSnapshot,
  growthReport,
  type HotspotReport,
} from "./hotspots.js";
import { classHistogram } from "./jvm.js";

export async function sampleOnce(
  jcmd: string,
  pid: number,
  top: number,
  prev?: ClassHistogram,
): Promise<{ snap: ClassHistogram; report: HotspotReport }> {
  const snap = await classHistogram(jcmd, pid);
  const report = fromSnapshot(snap, top);
  if (prev) {
    report.growers = growthReport(prev, snap, top);
  }
  return { snap, report };
}

export async function runAgentLoop(
  jcmd: string,
  pid: number,
  intervalMs: number,
  top: number,
  samples: number | undefined,
  onTick: (tick: number, report: HotspotReport) => void,
): Promise<void> {
  let prev: ClassHistogram | undefined;
  let tick = 0;

  for (;;) {
    tick += 1;
    const { snap, report } = await sampleOnce(jcmd, pid, top, prev);
    onTick(tick, report);
    if (samples !== undefined && tick >= samples) break;
    prev = snap;
    await new Promise((r) => setTimeout(r, intervalMs));
  }
}