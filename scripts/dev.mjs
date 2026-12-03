import { spawn } from 'node:child_process';

const isWindows = process.platform === 'win32';
const npmCmd = isWindows ? 'npm.cmd' : 'npm';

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

function startService(name, args) {
  const child = spawn(npmCmd, args, {
    stdio: ['inherit', 'pipe', 'pipe'],
    shell: isWindows,
  });

  if (child.stdout) prefixStream(child.stdout, name, process.stdout);
  if (child.stderr) prefixStream(child.stderr, name, process.stderr);

  return child;
}

const backend = startService('backend', ['--prefix', 'backend', 'run', 'dev']);
const frontend = startService('frontend', ['--prefix', 'frontend', 'run', 'dev']);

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
