# jmd-node

Node.js port of [**jmd**](https://github.com/somayaj/jmd): attach to local JVMs with **`jcmd`**, surface **memory hotspots**, run a live **web dashboard** (SSE), and use the same CLI workflows as the Rust tool.

## Requirements

- Node.js 20+
- JDK with `jcmd` on `PATH` or `JAVA_HOME`

## Install & build

```bash
npm install
npm run build
npm link   # optional: global `jmd` from this package
```

## Commands

```bash
# List JVMs
npx jmd list

# One-shot hotspots
npx jmd hotspots 12345 --top 25

# Terminal agent
npx jmd agent 12345 --interval 5s

# Web dashboard
npx jmd serve 12345 --port 3030
# → http://127.0.0.1:3030/
```

| Command | Description |
|---------|-------------|
| `list` | `jcmd -l` |
| `heap-info <pid>` | `GC.heap_info` |
| `histogram <pid>` | Parsed class histogram |
| `hotspots <pid>` | Top classes by bytes |
| `agent <pid>` | Poll histogram + growth |
| `serve <pid>` | HTTP UI + `/api/stream` SSE |
| `dump <pid> -o path` | `GC.heap_dump` |

`.hprof` deep analysis is not included yet (Rust `jmd analyze` uses `jvm-hprof`). Live hotspot profiling is fully supported.

## Conventional commits

Use `feat:`, `fix:`, `docs:`, `chore:`, etc.