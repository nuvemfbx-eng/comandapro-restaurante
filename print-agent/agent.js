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

function runExecFile(cmd, args, options = {}) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { timeout: 8000, ...options }, (err, stdout, stderr) => {
      if (err) return reject(new Error(stderr?.trim() || err.message));
      resolve(stdout || '');
    });
  });
}

/**
 * Descobre impressoras instaladas no computador (Windows Spooler, macOS/Linux CUPS e portas /dev/usb/lp*).
 */
export async function discoverLocalUsbAndSpoolerPrinters() {
  const results = [];
  const seen = new Set();
  const add = (item) => {
    const key = `${item.kind}:${item.devicePath}`;
    if (!item.devicePath || seen.has(key)) return;
    seen.add(key);
    results.push(item);
  };

  if (process.platform === 'win32') {
    try {
      const out = await runExecFile('powershell.exe', [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        'Get-Printer | Select-Object Name,DriverName,PortName,Default | ConvertTo-Json -Compress',
      ]);
      const raw = JSON.parse(out.trim() || '[]');
      const arr = Array.isArray(raw) ? raw : raw ? [raw] : [];
      for (const p of arr) {
        if (!p?.Name) continue;
        add({
          name: String(p.Name),
          devicePath: String(p.Name),
          driverName: String(p.DriverName || ''),
          portName: String(p.PortName || ''),
          platform: 'windows',
          isDefault: Boolean(p.Default),
          kind: 'spooler',
        });
      }
    } catch {
      // Fallback caso Get-Printer esteja indisponível
    }
    return results;
  }

  // Linux / macOS: portas diretas USB (/dev/usb/lp*, /dev/ttyUSB*, /dev/ttyACM*)
  if (process.platform === 'linux') {
    for (const dir of ['/dev/usb', '/dev']) {
      try {
        const entries = fs.readdirSync(dir);
        for (const entry of entries) {
          if (
            (dir === '/dev/usb' && entry.startsWith('lp')) ||
            (dir === '/dev' && (entry.startsWith('usb/lp') || entry.startsWith('ttyUSB') || entry.startsWith('ttyACM')))
          ) {
            const full = `${dir}/${entry}`;
            add({
              name: `Porta USB (${full})`,
              devicePath: full,
              driverName: 'USB Raw ESC/POS',
              portName: full,
              platform: 'linux',
              isDefault: false,
              kind: 'usb_dev',
            });
          }
        }
      } catch {
        // Ignora diretório inexistente
      }
    }
  }

  // Linux / macOS: filas do Spooler CUPS (`lpstat -p -d`)
  try {
    const out = await runExecFile('lpstat', ['-p', '-d']);
    let defaultQueue = '';
    const defMatch = out.match(/system default destination:\s*(\S+)|destino padrão do sistema:\s*(\S+)/i);
    if (defMatch) defaultQueue = defMatch[1] || defMatch[2] || '';

    for (const line of out.split(/\r?\n/)) {
      const m = line.match(/^(?:printer|impressora)\s+(\S+)/i);
      if (m && m[1]) {
        const queueName = m[1];
        add({
          name: queueName,
          devicePath: queueName,
          driverName: process.platform === 'darwin' ? 'macOS CUPS' : 'Linux CUPS',
          portName: 'Spooler',
          platform: process.platform,
          isDefault: queueName === defaultQueue,
          kind: 'spooler',
        });
      }
    }
  } catch {
    // CUPS não instalado ou sem impressoras
  }

  return results;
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

function sendWindowsRawSpooler(printerName, buffer) {
  const psScript = `
$code = @"
using System;
using System.Runtime.InteropServices;
public class RawPrinter {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  public class DOCINFOA {
    [MarshalAs(UnmanagedType.LPWStr)] public string pDocName;
    [MarshalAs(UnmanagedType.LPWStr)] public string pOutputFile;
    [MarshalAs(UnmanagedType.LPWStr)] public string pDataType;
  }
  [DllImport("winspool.Drv", EntryPoint = "OpenPrinterW", SetLastError = true, CharSet = CharSet.Unicode)]
  public static extern bool OpenPrinter(string szPrinter, out IntPtr hPrinter, IntPtr pd);
  [DllImport("winspool.Drv", EntryPoint = "ClosePrinter", SetLastError = true)]
  public static extern bool ClosePrinter(IntPtr hPrinter);
  [DllImport("winspool.Drv", EntryPoint = "StartDocPrinterW", SetLastError = true, CharSet = CharSet.Unicode)]
  public static extern bool StartDocPrinter(IntPtr hPrinter, Int32 level, [In, MarshalAs(UnmanagedType.LPStruct)] DOCINFOA di);
  [DllImport("winspool.Drv", EntryPoint = "EndDocPrinter", SetLastError = true)]
  public static extern bool EndDocPrinter(IntPtr hPrinter);
  [DllImport("winspool.Drv", EntryPoint = "StartPagePrinter", SetLastError = true)]
  public static extern bool StartPagePrinter(IntPtr hPrinter);
  [DllImport("winspool.Drv", EntryPoint = "EndPagePrinter", SetLastError = true)]
  public static extern bool EndPagePrinter(IntPtr hPrinter);
  [DllImport("winspool.Drv", EntryPoint = "WritePrinter", SetLastError = true)]
  public static extern bool WritePrinter(IntPtr hPrinter, IntPtr pBytes, Int32 dwCount, out Int32 dwWritten);
  public static void SendBytes(string printer, byte[] bytes) {
    IntPtr hPrinter;
    if (!OpenPrinter(printer, out hPrinter, IntPtr.Zero)) throw new Exception("Nao foi possivel abrir a impressora: " + printer);
    var di = new DOCINFOA { pDocName = "ComandaPro ESC/POS", pDataType = "RAW" };
    if (!StartDocPrinter(hPrinter, 1, di)) { ClosePrinter(hPrinter); throw new Exception("StartDocPrinter falhou"); }
    StartPagePrinter(hPrinter);
    IntPtr pUnmanagedBytes = Marshal.AllocCoTaskMem(bytes.Length);
    Marshal.Copy(bytes, 0, pUnmanagedBytes, bytes.Length);
    Int32 written;
    bool ok = WritePrinter(hPrinter, pUnmanagedBytes, bytes.Length, out written);
    Marshal.FreeCoTaskMem(pUnmanagedBytes);
    EndPagePrinter(hPrinter);
    EndDocPrinter(hPrinter);
    ClosePrinter(hPrinter);
    if (!ok) throw new Exception("WritePrinter falhou");
  }
}
"@
Add-Type -TypeDefinition $code -Language CSharp
$bytes = [Convert]::FromBase64String($env:COMANDAPRO_RAW_B64)
[RawPrinter]::SendBytes($env:COMANDAPRO_PRINTER_NAME, $bytes)
`;
  return runExecFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', psScript], {
    env: {
      ...process.env,
      COMANDAPRO_PRINTER_NAME: printerName,
      COMANDAPRO_RAW_B64: buffer.toString('base64'),
    },
  });
}

function sendUsbEscPos(usbDevice, buffer) {
  return new Promise((resolve, reject) => {
    if (!usbDevice) return reject(new Error('Dispositivo USB não configurado.'));
    if (usbDevice.startsWith('webusb:') || usbDevice.startsWith('serial:')) {
      return reject(new Error('Impressora configurada para impressão direta pelo navegador (WebUSB).'));
    }
    if (process.platform === 'win32') {
      sendWindowsRawSpooler(usbDevice, buffer).then(resolve).catch(reject);
      return;
    }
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
  console.log('[PrintAgent] Varrendo rede local / Wi-Fi e impressoras USB instaladas...');
  const [{ subnetsScanned, discoveredPrinters }, usbPrinters] = await Promise.all([
    scanLocalNetworkPrinters([9100]),
    discoverLocalUsbAndSpoolerPrinters(),
  ]);
  console.log(`[PrintAgent] Sub-redes verificadas: ${subnetsScanned.join(', ') || 'nenhuma sub-rede privada detectada'}`);
  if (discoveredPrinters.length === 0) {
    console.log('[PrintAgent] Nenhuma impressora de rede respondendo na porta 9100 encontrada.');
  } else {
    for (const p of discoveredPrinters) {
      console.log(`  -> [REDE] ${p.ip}:${p.porta} ${p.hostname ? `(${p.hostname})` : ''} [${p.interfaceRede}, ${p.latenciaMs}ms]`);
    }
  }
  if (usbPrinters.length === 0) {
    console.log('[PrintAgent] Nenhuma impressora USB / Spooler local encontrada.');
  } else {
    for (const u of usbPrinters) {
      console.log(`  -> [USB/PC] ${u.name} (${u.devicePath})${u.isDefault ? ' [Padrão]' : ''}`);
    }
  }
  process.exit(0);
}

if (!AGENT_TOKEN) {
  console.error('[PrintAgent] ERRO: Defina a variável COMANDAPRO_PRINT_TOKEN (disponível em Configurações -> Impressoras).');
  console.error('[PrintAgent] Dica: Para apenas buscar IPs e impressoras USB locais, execute: node agent.js --scan');
  process.exit(1);
}

const processedJobIds = new Set();
let cachedPrinters = [];
let cachedUsbPrinters = [];
let scanInProgress = false;

async function runNetworkDiscoveryAndReport() {
  if (scanInProgress) return;
  scanInProgress = true;
  try {
    console.log('[PrintAgent] Iniciando busca de impressoras Wi-Fi, Rede Local e USB solicitada pelo painel...');
    const [netResult, usbPrinters] = await Promise.all([
      scanLocalNetworkPrinters([9100]),
      discoverLocalUsbAndSpoolerPrinters(),
    ]);
    cachedUsbPrinters = usbPrinters;
    await api('/api/print-agent/report-scan', {
      ...netResult,
      discoveredUsbPrinters: usbPrinters,
    });
    console.log(
      `[PrintAgent] Busca concluída: ${netResult.discoveredPrinters.length} de rede e ${usbPrinters.length} USB/Spooler.`
    );
  } catch (err) {
    console.warn('[PrintAgent] Falha ao reportar busca de rede:', err.message);
  } finally {
    scanInProgress = false;
  }
}

async function runHeartbeat() {
  try {
    cachedUsbPrinters = await discoverLocalUsbAndSpoolerPrinters();
    const usbNames = new Set(cachedUsbPrinters.map((u) => u.devicePath));
    const statusMap = {};
    for (const p of cachedPrinters) {
      if (p.conexao === 'navegador') {
        statusMap[p.id] = Boolean(p.ativa);
      } else if (p.conexao === 'usb') {
        if (p.usbDevice?.startsWith('webusb:') || p.usbDevice?.startsWith('serial:')) {
          statusMap[p.id] = true;
        } else if (p.usbDevice?.startsWith('/dev/')) {
          statusMap[p.id] = fs.existsSync(p.usbDevice);
        } else {
          statusMap[p.id] = Boolean(p.usbDevice && (usbNames.size === 0 || usbNames.has(p.usbDevice)));
        }
      } else if (p.ip) {
        const probeTimeout = p.conexao === 'wifi' ? 3200 : 2000;
        const probe = await checkTcpPrinter(p.ip, p.porta || 9100, probeTimeout);
        statusMap[p.id] = probe.ok;
      } else {
        statusMap[p.id] = false;
      }
    }
    const resp = await api('/api/print-agent/heartbeat', {
      impressorasStatus: statusMap,
      discoveredUsbPrinters: cachedUsbPrinters,
    });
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
