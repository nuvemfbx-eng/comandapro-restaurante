#!/usr/bin/env node
/**
 * Receptor TCP/IP ESC/POS (porta configurável) para testes locais e validação E2E
 * das impressoras térmicas do BAR e da COZINHA sem hardware físico.
 */
import net from 'node:net';

export function createTcpPrinterReceiver(name, port) {
  const receivedJobs = [];
  const server = net.createServer((socket) => {
    const chunks = [];
    socket.on('data', (chunk) => chunks.push(chunk));
    socket.on('end', () => {
      const raw = Buffer.concat(chunks);
      const readable = raw.toString('ascii').replace(/[\x00-\x09\x0B-\x1F]/g, '');
      receivedJobs.push({
        receivedAt: new Date().toISOString(),
        bytes: raw.length,
        text: readable,
      });
    });
  });

  return {
    name,
    port,
    receivedJobs,
    start: () =>
      new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(port, '127.0.0.1', () => resolve());
      }),
    stop: () =>
      new Promise((resolve) => {
        server.close(() => resolve());
      }),
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const port = Number(process.argv[2] || 9101);
  const name = process.argv[3] || 'Impressora Teste';
  const receiver = createTcpPrinterReceiver(name, port);
  await receiver.start();
  console.log(`[TCP Printer] ${name} escutando em 127.0.0.1:${port}`);
}
