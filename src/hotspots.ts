import type { ClassHistogram } from "./histogram.js";

export interface ClassHotspot {
  class_name: string;
  instances: number;
  bytes: number;
  pct_of_heap: number;
  rank_by_bytes: number;
}

export interface HotspotGrowth {
  class_name: string;
  delta_bytes: number;
  delta_instances: number;
  bytes_now: number;
  instances_now: number;
}

export interface HotspotReport {
  pid: number;
  sampled_at: string;
  total_bytes: number;
  total_instances: number;
  top_by_bytes: ClassHotspot[];
  growers: HotspotGrowth[];
}

function pct(part: number, total: number): number {
  return total === 0 ? 0 : (part / total) * 100;
}

export function fromSnapshot(
  snap: ClassHistogram,
  top: number,
): HotspotReport {
  const sorted = [...snap.entries].sort(
    (a, b) => b.bytes - a.bytes || b.instances - a.instances,
  );

  const top_by_bytes: ClassHotspot[] = sorted
    .slice(0, top)
    .map((e, i) => ({
      class_name: e.className,
      instances: e.instances,
      bytes: e.bytes,
      pct_of_heap: pct(e.bytes, snap.totalBytes),
      rank_by_bytes: i + 1,
    }));

  return {
    pid: snap.pid,
    sampled_at: snap.sampledAt,
    total_bytes: snap.totalBytes,
    total_instances: snap.totalInstances,
    top_by_bytes,
    growers: [],
  };
}

export function growthReport(
  prev: ClassHistogram,
  curr: ClassHistogram,
  top: number,
): HotspotGrowth[] {
  const prevMap = new Map(
    prev.entries.map((e) => [e.className, e]),
  );

  const deltas: HotspotGrowth[] = [];
  for (const e of curr.entries) {
    const p = prevMap.get(e.className);
    const prevBytes = p?.bytes ?? 0;
    const prevInst = p?.instances ?? 0;
    const db = e.bytes - prevBytes;
    const di = e.instances - prevInst;
    if (db !== 0 || di !== 0) {
      deltas.push({
        class_name: e.className,
        delta_bytes: db,
        delta_instances: di,
        bytes_now: e.bytes,
        instances_now: e.instances,
      });
    }
  }

  deltas.sort((a, b) => b.delta_bytes - a.delta_bytes);
  return deltas.slice(0, top);
}