#!/usr/bin/env node
/**
 * ComandaPro — Agente Local de Impressão Térmica (ESC/POS)
 *
 * Executa no computador ou Raspberry Pi conectado ao Wi-Fi / Rede Local do restaurante.
 * - Suporta impressoras térmicas Wi-Fi (sem fio), Rede Cabeada (Ethernet/LAN) e USB locais
 * - Comunica-se com o servidor via token autenticado (X-Print-Agent-Token)
 * - Varre automaticamente a sub-rede local (/24 na porta 9100) para descobrir impressoras Wi-Fi e LAN
 *   (via comando `node agent.js --scan` ou sob demanda pelo botão "Buscar na Rede / Wi-Fi" no painel web)
 * - Envia heartbeat periódico testando conectividade TCP/Wi-Fi/USB de cada impressora
 * - Faz claim atômico dos jobs da fila (impede impressão duplicada)
 * - Inclui retry rápido para impressoras Wi-Fi em modo de economia de energia (wake-up)
 * - Faz failover automático para impressora reserva quando configurada
 * - Confirma ACK somente após transmissão concluída sem erro no socket/porta
 */

import net from 'node:net';
import fs from 'node:fs';
import os from 'node:os';
import dns from 'node:dns';
import { execFile } from 'node:child_process';

const SERVER_URL = (process.env.COMANDAPRO_URL || 'http://localhost:8080').replace(/\/+$/, '');
const AGENT_TOKEN = process.env.COMANDAPRO_PRINT_TOKEN || '';
const POLL_MS = Math.max(500, Number(process.env.POLL_MS || 1500));
const HEARTBEAT_MS = Math.max(5000, Number(process.env.HEARTBEAT_MS || 15000));
const TCP_TIMEOUT_MS = Number(process.env.TCP_TIMEOUT_MS || 4000);
const CLI_SCAN_ONLY = process.argv.includes('--scan');

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function api(path, body = {}) {
  const res = await fetch(`${SERVER_URL}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Print-Agent-Token': AGENT_TOKEN,
    },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

function checkTcpPrinter(ip, porta, timeoutMs = 2200) {
  return new Promise((resolve) => {
    const start = Date.now();
    const socket = new net.Socket();
    let settled = false;
    const finish = (ok) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve({ ok, latenciaMs: Date.now() - start });
    };
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false));
    socket.once('error', () => finish(false));
    socket.connect(Number(porta || 9100), ip);
  });
}

function isPrivateIpv4(ip) {
  if (!ip || typeof ip !== 'string') return false;
  if (ip.startsWith('10.') || ip.startsWith('192.168.')) return true;
  const m = ip.match(/^172\.(\d+)\./);
  if (m) {
    const second = Number(m[1]);
    return second >= 16 && second <= 31;
  }
  return false;
}

/**
 * Descobre impressoras térmicas Wi-Fi e Rede LAN escutando na porta Raw ESC/POS (9100)
 * em todas as sub-redes privadas IPv4 do computador onde o agente está rodando.
 */
export async function scanLocalNetworkPrinters(ports = [9100]) {
  const interfaces = os.networkInterfaces();
  const subnets = new Map();

  for (const [ifaceName, addrs] of Object.entries(interfaces)) {
    for (const addr of addrs || []) {
      const family = typeof addr.family === 'string' ? addr.family : addr.family === 4 ? 'IPv4' : '';
      if (family === 'IPv4' && !addr.internal && isPrivateIpv4(addr.address)) {
        const parts = addr.address.split('.');
        if (parts.length === 4) {
          const prefix = `${parts[0]}.${parts[1]}.${parts[2]}`;
          if (!subnets.has(prefix)) {
            subnets.set(prefix, { prefix, selfIp: addr.address, interfaceRede: ifaceName });
          }
        }
      }
    }
  }

  const targets = [];
  for (const { prefix, selfIp, interfaceRede } of subnets.values()) {
    for (let host = 1; host <= 254; host++) {
      const ip = `${prefix}.${host}`;
      if (ip === selfIp) continue;
      for (const porta of ports) {
        targets.push({ ip, porta, interfaceRede });
      }
    }
  }

  const discovered = [];
  const CONCURRENCY = 45;
  let idx = 0;

  async function worker() {
    while (idx < targets.length) {
      const current = targets[idx++];
      const probe = await checkTcpPrinter(current.ip, current.porta, 450);
      if (probe.ok) {
        let hostname = '';
        try {
          const names = await Promise.race([
            dns.promises.reverse(current.ip),
            sleep(600).then(() => []),
          ]);
          if (Array.isArray(names) && names[0]) hostname = names[0];
        } catch {
          hostname = '';
        }
        discovered.push({
          ip: current.ip,
          porta: current.porta,
          hostname,
          latenciaMs: probe.latenciaMs,
          interfaceRede: current.interfaceRede,
        });
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, Math.max(1, targets.length)) }, () => worker()));
  discovered.sort((a, b) => a.ip.localeCompare(b.ip, undefined, { numeric: true }));

  return {
    subnetsScanned: Array.from(subnets.keys()).map((p) => `${p}.0/24`),
    discoveredPrinters: discovered,
  };
}

function sendTcpEscPos(ip, porta, buffer, timeoutMs = TCP_TIMEOUT_MS) {
  return new Promise((resolve, reject) => {
    const socket = new net.Socket();
    let done = false;
    socket.setTimeout(timeoutMs);

    socket.once('error', (err) => {
      if (done) return;
      done = true;
      socket.destroy();
      reject(new Error(`TCP ${ip}:${porta} -> ${err.message}`));
    });
    socket.once('timeout', () => {
      if (done) return;
      done = true;
      socket.destroy();
      reject(new Error(`Timeout (${timeoutMs}ms) ao conectar em ${ip}:${porta}`));
    });
    socket.connect(Number(porta || 9100), ip, () => {
      socket.write(buffer, (err) => {
        if (err) {
          done = true;
          socket.destroy();
          return reject(err);
        }
        socket.end(() => {
          if (!done) {
            done = true;
            resolve();
          }
        });
      });
    });
  });
}

function sendUsbEscPos(usbDevice, buffer) {
  return new Promise((resolve, reject) => {
    if (!usbDevice) return reject(new Error('Dispositivo USB não configurado.'));
    if (usbDevice.startsWith('/dev/')) {
      fs.writeFile(usbDevice, buffer, (err) => (err ? reject(err) : resolve()));
      return;
    }
    // Fallback para fila CUPS/lp no Linux/macOS (raw ESC/POS)
    const child = execFile('lp', ['-d', usbDevice, '-o', 'raw'], (err) => {
      if (err) return reject(new Error(`Spooler USB (${usbDevice}): ${err.message}`));
      resolve();
    });
    child.stdin.end(buffer);
  });
}

async function dispatchToPrinter(printer, escposBuffer) {
  if (printer.conexao === 'usb') {
    await sendUsbEscPos(printer.usbDevice, escposBuffer);
    return;
  }

  const timeout = Number(printer.timeoutMs) || (printer.conexao === 'wifi' ? 6000 : TCP_TIMEOUT_MS);
  const porta = Number(printer.porta || 9100);

  try {
    await sendTcpEscPos(printer.ip, porta, escposBuffer, timeout);
  } catch (firstErr) {
    // Impressoras Wi-Fi frequentemente entram em sleep do rádio Wi-Fi; 1 retry curto acorda a interface
    if (printer.conexao === 'wifi') {
      await sleep(800);
      await sendTcpEscPos(printer.ip, porta, escposBuffer, Math.max(timeout, 6500));
      return;
    }
    throw firstErr;
  }
}

if (CLI_SCAN_ONLY) {
  console.log('[PrintAgent] Varrendo rede local / Wi-Fi em busca de impressoras térmicas (porta 9100)...');
  const { subnetsScanned, discoveredPrinters } = await scanLocalNetworkPrinters([9100]);
  console.log(`[PrintAgent] Sub-redes verificadas: ${subnetsScanned.join(', ') || 'nenhuma sub-rede privada detectada'}`);
  if (discoveredPrinters.length === 0) {
    console.log('[PrintAgent] Nenhuma impressora respondendo na porta 9100 encontrada.');
  } else {
    for (const p of discoveredPrinters) {
      console.log(`  -> ${p.ip}:${p.porta} ${p.hostname ? `(${p.hostname})` : ''} [${p.interfaceRede}, ${p.latenciaMs}ms]`);
    }
  }
  process.exit(0);
}

if (!AGENT_TOKEN) {
  console.error('[PrintAgent] ERRO: Defina a variável COMANDAPRO_PRINT_TOKEN (disponível em Configurações -> Impressoras).');
  console.error('[PrintAgent] Dica: Para apenas buscar IPs de impressoras Wi-Fi/Rede na sub-rede local, execute: node agent.js --scan');
  process.exit(1);
}

const processedJobIds = new Set();
let cachedPrinters = [];
let scanInProgress = false;

async function runNetworkDiscoveryAndReport() {
  if (scanInProgress) return;
  scanInProgress = true;
  try {
    console.log('[PrintAgent] Iniciando busca de impressoras Wi-Fi / Rede Local solicitada pelo painel...');
    const result = await scanLocalNetworkPrinters([9100]);
    await api('/api/print-agent/report-scan', result);
    console.log(
      `[PrintAgent] Busca concluída: ${result.discoveredPrinters.length} impressora(s) encontrada(s) em ${result.subnetsScanned.join(', ') || 'LAN'}.`
    );
  } catch (err) {
    console.warn('[PrintAgent] Falha ao reportar busca de rede:', err.message);
  } finally {
    scanInProgress = false;
  }
}

async function runHeartbeat() {
  try {
    const statusMap = {};
    for (const p of cachedPrinters) {
      if (p.conexao === 'usb') {
        statusMap[p.id] = Boolean(p.usbDevice && (p.usbDevice.startsWith('/dev/') ? fs.existsSync(p.usbDevice) : true));
      } else if (p.ip) {
        const probeTimeout = p.conexao === 'wifi' ? 3200 : 2000;
        const probe = await checkTcpPrinter(p.ip, p.porta || 9100, probeTimeout);
        statusMap[p.id] = probe.ok;
      } else {
        statusMap[p.id] = false;
      }
    }
    const resp = await api('/api/print-agent/heartbeat', { impressorasStatus: statusMap });
    cachedPrinters = resp.impressoras || [];
    if (resp.scanRequested) {
      runNetworkDiscoveryAndReport();
    }
  } catch (err) {
    console.warn('[PrintAgent] Falha no heartbeat:', err.message);
  }
}

async function pollQueue() {
  try {
    const claimed = await api('/api/print-agent/claim');
    if (!claimed || !claimed.job) return;

    const { job, impressora, impressoraReserva } = claimed;
    if (processedJobIds.has(job.idempotencyKey) && job.status !== 'reenvio_solicitado') {
      console.log(`[PrintAgent] Job ${job.id} já processado localmente, confirmando ACK.`);
      await api('/api/print-agent/ack', { jobId: job.id });
      return;
    }

    const buffer = Buffer.from(job.escposBase64, 'base64');
    const vias = Math.max(1, Number(impressora?.vias || 1));

    try {
      for (let i = 0; i < vias; i++) {
        await dispatchToPrinter(impressora, buffer);
      }
      processedJobIds.add(job.idempotencyKey);
      await api('/api/print-agent/ack', {
        jobId: job.id,
        impressoraUtilizadaNome: impressora.nome,
      });
      console.log(
        `[PrintAgent] IMPRESSO OK | Job ${job.id} | Setor: ${job.setorNome} | Impressora: ${impressora.nome} (${(impressora.conexao || 'rede').toUpperCase()})`
      );
    } catch (primaryErr) {
      console.warn(`[PrintAgent] Erro na impressora principal (${impressora.nome}): ${primaryErr.message}`);
      if (impressoraReserva && impressoraReserva.ativa) {
        try {
          await dispatchToPrinter(impressoraReserva, buffer);
          processedJobIds.add(job.idempotencyKey);
          await api('/api/print-agent/ack', {
            jobId: job.id,
            impressoraUtilizadaNome: `${impressoraReserva.nome} (Reserva)`,
          });
          console.log(`[PrintAgent] FAILOVER OK | Job ${job.id} impresso na reserva ${impressoraReserva.nome}`);
          return;
        } catch (backupErr) {
          await api('/api/print-agent/fail', {
            jobId: job.id,
            erro: `Principal: ${primaryErr.message} | Reserva: ${backupErr.message}`,
            retentar: true,
          });
          return;
        }
      }
      await api('/api/print-agent/fail', {
        jobId: job.id,
        erro: primaryErr.message,
        retentar: true,
      });
    }
  } catch (err) {
    console.warn('[PrintAgent] Erro no loop da fila:', err.message);
  }
}

console.log(`[PrintAgent] Iniciando ComandaPro Print Agent (Wi-Fi / Rede LAN / USB) conectado a ${SERVER_URL}`);
await runHeartbeat();
setInterval(runHeartbeat, HEARTBEAT_MS);
setInterval(pollQueue, POLL_MS);
