import { execFileSync } from 'node:child_process';
import { createConnection, createServer, type Socket } from 'node:net';

export function step(text: string): void {
  process.stdout.write(`==> ${text}\n`);
}

export function answers(port: number): Promise<boolean> {
  return new Promise((settle) => {
    const socket = createConnection({ host: '127.0.0.1', port });
    socket.once('connect', () => {
      socket.destroy();
      settle(true);
    });
    socket.once('error', () => settle(false));
  });
}

function docker(...args: string[]): string {
  return execFileSync('docker', args, { encoding: 'utf8' }).trim();
}

/** Forwards 127.0.0.1:`port` to the same port of a compose service, the way the offline overlay's internal network needs. */
export function forward(project: string, port: number, service: string): () => void {
  const container = docker(
    'ps',
    '-q',
    '--filter',
    `label=com.docker.compose.project=${project}`,
    '--filter',
    `label=com.docker.compose.service=${service}`
  );
  const host = docker(
    'inspect',
    '-f',
    '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}',
    container
  );
  step(`forwarding 127.0.0.1:${port} to ${service} at ${host}:${port}`);
  const sockets = new Set<Socket>();
  const server = createServer((client) => {
    const upstream = createConnection({ host, port });
    for (const socket of [client, upstream]) {
      sockets.add(socket);
      socket.on('close', () => sockets.delete(socket));
    }
    client.on('error', () => upstream.destroy());
    upstream.on('error', () => client.destroy());
    client.pipe(upstream).pipe(client);
  }).listen(port, '127.0.0.1');
  return () => {
    server.close();
    for (const socket of sockets) socket.destroy();
  };
}
