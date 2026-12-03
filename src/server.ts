import EventEmitter from "node:events";
import path from "node:path";
import { fileURLToPath } from "node:url";

import cors from "@fastify/cors";
import fastifyStatic from "@fastify/static";
import Fastify from "fastify";

import { sampleOnce } from "./agent.js";
import { fromSnapshot, type HotspotReport } from "./hotspots.js";
import { listProcesses } from "./jvm.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const webRoot = path.join(__dirname, "..", "web");

export interface AgentFrame {
  tick: number;
  error?: string;
  report: HotspotReport;
}

export async function startServer(opts: {
  jcmd: string;
  pid: number;
  port: number;
  intervalMs: number;
  top: number;
}): Promise<void> {
  const bus = new EventEmitter();
  bus.setMaxListeners(100);

  let latest: AgentFrame | undefined;
  let tick = 0;
  let prev = undefined as Awaited<
    ReturnType<typeof sampleOnce>
  >["snap"] | undefined;

  const sampleLoop = async () => {
    for (;;) {
      tick += 1;
      try {
        const { snap, report } = await sampleOnce(
          opts.jcmd,
          opts.pid,
          opts.top,
          prev,
        );
        prev = snap;
        const frame: AgentFrame = { tick, report };
        latest = frame;
        bus.emit("frame", frame);
      } catch (e) {
        const frame: AgentFrame = {
          tick,
          error: e instanceof Error ? e.message : String(e),
          report: fromSnapshot(
            {
              pid: opts.pid,
              sampledAt: new Date().toISOString(),
              entries: [],
              totalInstances: 0,
              totalBytes: 0,
            },
            opts.top,
          ),
        };
        latest = frame;
        bus.emit("frame", frame);
      }
      await new Promise((r) => setTimeout(r, opts.intervalMs));
    }
  };
  void sampleLoop();

  const app = Fastify({ logger: false });
  await app.register(cors, { origin: true });

  app.get("/api/meta", async () => ({
    pid: opts.pid,
    top: opts.top,
  }));

  app.get("/api/processes", async () => {
    const procs = await listProcesses(opts.jcmd);
    return procs.map((p) => ({
      pid: p.pid,
      main_class: p.mainClass,
      cmdline: p.cmdline,
    }));
  });

  app.get("/api/snapshot", async (_req, reply) => {
    if (!latest) {
      return reply.status(202).send({ status: "waiting_for_first_sample" });
    }
    return latest;
  });

  app.get("/api/stream", async (req, reply) => {
    reply.hijack();
    const raw = reply.raw;
    raw.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    });

    if (latest) {
      raw.write(
        `event: hotspot\ndata: ${JSON.stringify(latest)}\n\n`,
      );
    }

    const onFrame = (frame: AgentFrame) => {
      raw.write(
        `event: hotspot\ndata: ${JSON.stringify(frame)}\n\n`,
      );
    };
    bus.on("frame", onFrame);
    req.raw.on("close", () => {
      bus.off("frame", onFrame);
    });
  });

  await app.register(fastifyStatic, {
    root: webRoot,
    prefix: "/",
    decorateReply: false,
  });

  const host = "127.0.0.1";
  await app.listen({ port: opts.port, host });
  console.error(
    `jmd dashboard → http://${host}:${opts.port}/ (pid ${opts.pid}, every ${opts.intervalMs}ms)`,
  );
}