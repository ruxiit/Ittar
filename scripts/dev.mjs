import { spawn } from 'node:child_process';
import net from 'node:net';

const isWindows = process.platform === 'win32';
const npmCmd = isWindows ? 'npm.cmd' : 'npm';

const DEFAULT_BACKEND_PORT = 5000;
const DEFAULT_FRONTEND_PORT = 3000;
const PORT_SCAN_LIMIT = 50;

/**
 * Resolves true when nothing is listening on the given port.
 * Both IPv4 and IPv6 are probed because Node/Express may bind either one.
 */
function isPortFree(port) {
  const probe = (host) =>
    new Promise((resolve) => {
      const server = net.createServer();
      server.unref();
      server.once('error', () => resolve(false));
      server.once('listening', () => server.close(() => resolve(true)));
      server.listen({ port, host, exclusive: true });
    });

  return Promise.all([probe('::'), probe('0.0.0.0')]).then((results) =>
    results.every(Boolean)
  );
}

async function findFreePort(start) {
  for (let port = start; port < start + PORT_SCAN_LIMIT; port += 1) {
    if (await isPortFree(port)) return port;
  }
  throw new Error(`No free port found in range ${start}-${start + PORT_SCAN_LIMIT - 1}`);
}

function prefixStream(stream, label, target) {
  let buffer = '';
  stream.on('data', (chunk) => {
    buffer += chunk.toString();
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      if (line.length > 0) {
        target.write(`[${label}] ${line}\n`);
      }
    }
  });
  stream.on('end', () => {
    if (buffer.length > 0) {
      target.write(`[${label}] ${buffer}\n`);
    }
  });
}

function startService(name, args, env = {}) {
  const child = spawn(npmCmd, args, {
    stdio: ['inherit', 'pipe', 'pipe'],
    shell: isWindows,
    env: { ...process.env, ...env },
  });

  if (child.stdout) prefixStream(child.stdout, name, process.stdout);
  if (child.stderr) prefixStream(child.stderr, name, process.stderr);

  return child;
}

const backendPort = await findFreePort(DEFAULT_BACKEND_PORT);
const frontendPort = await findFreePort(DEFAULT_FRONTEND_PORT);

console.log(`[dev] Backend  : http://localhost:${backendPort}`);
console.log(`[dev] Frontend : http://localhost:${frontendPort}`);
console.log(`[dev] Swagger  : http://localhost:${backendPort}/api-docs`);

const backend = startService('backend', ['--prefix', 'backend', 'run', 'dev'], {
  PORT: String(backendPort),
});
const frontend = startService('frontend', ['--prefix', 'frontend', 'run', 'dev'], {
  PORT: String(frontendPort),
  NEXT_PUBLIC_API_BASE_URL: `http://localhost:${backendPort}/api`,
});

let shuttingDown = false;

function shutdown(signal = 'SIGTERM') {
  if (shuttingDown) return;
  shuttingDown = true;

  for (const child of [backend, frontend]) {
    if (!child.killed && child.pid) {
      if (isWindows) {
        spawn('taskkill', ['/pid', String(child.pid), '/f', '/t'], {
          stdio: 'ignore',
        });
      } else {
        child.kill(signal);
      }
    }
  }
}

process.on('SIGINT', () => {
  shutdown('SIGINT');
  process.exit(0);
});

process.on('SIGTERM', () => {
  shutdown('SIGTERM');
  process.exit(0);
});

for (const [name, child] of [
  ['backend', backend],
  ['frontend', frontend],
]) {
  child.on('exit', (code) => {
    if (!shuttingDown) {
      console.error(`[${name}] exited with code ${code ?? 1}`);
      shutdown('SIGTERM');
      process.exit(code ?? 1);
    }
  });
}
