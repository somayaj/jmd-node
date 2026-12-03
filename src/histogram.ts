const ROW =
  /^\s*(\d+):\s+(\d+)\s+(\d+)\s+(.+?)\s*$/;

export interface HistogramEntry {
  rank: number;
  instances: number;
  bytes: number;
  className: string;
}

export interface ClassHistogram {
  pid: number;
  sampledAt: string;
  entries: HistogramEntry[];
  totalInstances: number;
  totalBytes: number;
}

export function parseClassHistogram(
  pid: number,
  raw: string,
): ClassHistogram {
  const entries: HistogramEntry[] = [];

  for (const line of raw.split("\n")) {
    const trimmed = line.trimEnd();
    if (
      !trimmed ||
      trimmed.endsWith(":") ||
      trimmed.includes("#instances") ||
      trimmed.startsWith("---") ||
      trimmed.startsWith("Total")
    ) {
      continue;
    }
    const m = ROW.exec(trimmed);
    if (!m) continue;
    entries.push({
      rank: Number.parseInt(m[1], 10),
      instances: Number.parseInt(m[2], 10),
      bytes: Number.parseInt(m[3], 10),
      className: m[4].trim(),
    });
  }

  if (entries.length === 0) {
    throw new Error(
      `no histogram rows parsed; is this HotSpot/OpenJDK?\n---\n${raw}`,
    );
  }

  const totalInstances = entries.reduce((s, e) => s + e.instances, 0);
  const totalBytes = entries.reduce((s, e) => s + e.bytes, 0);

  return {
    pid,
    sampledAt: new Date().toISOString(),
    entries,
    totalInstances,
    totalBytes,
  };
}