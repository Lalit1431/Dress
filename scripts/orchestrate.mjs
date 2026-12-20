import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

const APPS = [
  { name: "backend", dir: "backend", color: "\x1b[36m", devPort: 8787 },
  { name: "website", dir: "webbharari-website", color: "\x1b[32m", devPort: 3000 },
  { name: "superadmin", dir: "super-admin", color: "\x1b[35m", devPort: 3001 },
  { name: "storeadmin", dir: "store-admin", color: "\x1b[33m", devPort: 3002 },
];

const RESET = "\x1b[0m";
const isWin = process.platform === "win32";
const npmCmd = isWin ? "npm.cmd" : "npm";

function prefixStream(stream, label, color, target) {
  let buffer = "";
  stream.on("data", (chunk) => {
    buffer += chunk.toString();
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      target.write(`${color}[${label}]${RESET} ${line}\n`);
    }
  });
  stream.on("end", () => {
    if (buffer.length > 0) {
      target.write(`${color}[${label}]${RESET} ${buffer}\n`);
    }
  });
}

function terminateChildTree(child) {
  if (!child || child.killed || child.pid == null) return;
  if (isWin) {
    spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], {
      stdio: "ignore",
      windowsHide: true,
    });
  } else {
    try {
      process.kill(-child.pid, "SIGTERM");
    } catch {
      child.kill("SIGTERM");
    }
  }
}

async function runSequential(scriptName) {
  for (const app of APPS) {
    const cwd = path.join(rootDir, app.dir);
    process.stdout.write(`\n${app.color}=== [${app.name}] npm run ${scriptName} ===${RESET}\n`);
    const code = await new Promise((resolve) => {
      const child = spawn(npmCmd, ["run", scriptName], {
        cwd,
        stdio: "inherit",
        shell: isWin,
      });
      child.on("exit", (exitCode) => resolve(exitCode ?? 1));
    });
    if (code !== 0) {
      process.stderr.write(`\n[${app.name}] failed with exit code ${code}\n`);
      process.exit(code);
    }
  }
  process.stdout.write(`\nAll applications completed 'npm run ${scriptName}' successfully.\n`);
}

function runDevAll() {
  const children = [];
  let shuttingDown = false;

  const shutdown = (signal = "SIGINT") => {
    if (shuttingDown) return;
    shuttingDown = true;
    process.stdout.write(`\nStopping all development servers (${signal})...\n`);
    for (const child of children) {
      terminateChildTree(child);
    }
    setTimeout(() => process.exit(0), 400);
  };

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));

  for (const app of APPS) {
    const cwd = path.join(rootDir, app.dir);
    const child = spawn(npmCmd, ["run", "dev"], {
      cwd,
      stdio: ["ignore", "pipe", "pipe"],
      shell: isWin,
      detached: !isWin,
    });
    prefixStream(child.stdout, `${app.name}:${app.devPort}`, app.color, process.stdout);
    prefixStream(child.stderr, `${app.name}:${app.devPort}`, app.color, process.stderr);
    child.on("exit", (code) => {
      if (!shuttingDown && code !== 0 && code !== null) {
        process.stderr.write(`${app.color}[${app.name}]${RESET} exited with code ${code}\n`);
      }
    });
    children.push(child);
  }
}

const mode = process.argv[2];
if (mode === "dev:all") {
  runDevAll();
} else if (mode === "build:all") {
  await runSequential("build");
} else if (mode === "typecheck:all") {
  await runSequential("typecheck");
} else {
  process.stderr.write("Usage: node scripts/orchestrate.mjs <dev:all|build:all|typecheck:all>\n");
  process.exit(1);
}
