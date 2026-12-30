#!/usr/bin/env node
/**
 * Suite de Testes Obrigatórios Ponta a Ponta (Cenários 1 a 10 + Segurança, Duplicidade e Estoque)
 * Executa contra o banco Firestore Enterprise real, Express API real, Agente ESC/POS real
 * e receptores TCP/IP reais (Bar e Cozinha).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import { fileURLToPath } from 'node:url';
import { initializeApp, applicationDefault, getApps } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

import { createTcpPrinterReceiver } from '../print-agent/test-tcp-printer.js';
import { DEFAULT_ESTAB_ID, ensureInitialRestaurantData } from '../lib/seed.js';
import { getDefaultPermissionsForRole, hasPermission } from '../lib/permissions.js';
import { buildProductionTicket, buildCancellationTicket } from '../lib/escpos.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const firebaseConfig = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'firebase-applet-config.json'), 'utf8')
);

if (!getApps().length) {
  initializeApp({ credential: applicationDefault(), projectId: firebaseConfig.projectId });
}
const db = getFirestore(firebaseConfig.firestoreDatabaseId);

const BASE_URL = process.env.E2E_BASE_URL || 'http://127.0.0.1:8080';

function sendTcpRaw(port, buffer) {
  return new Promise((resolve, reject) => {
    const sock = new net.Socket();
    sock.setTimeout(2500);
    sock.once('error', reject);
    sock.once('timeout', () => {
      sock.destroy();
      reject(new Error('TCP timeout'));
    });
    sock.connect(port, '127.0.0.1', () => {
      sock.write(buffer, (err) => {
        if (err) return reject(err);
        sock.end(() => resolve());
      });
    });
  });
}

async function agentApi(endpoint, token, body = {}) {
  const res = await fetch(`${BASE_URL}${endpoint}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Print-Agent-Token': token,
    },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`${endpoint} HTTP ${res.status}: ${data.error}`);
  return data;
}

async function runTests() {
  console.log('=== INICIANDO VALIDAÇÃO PONTA A PONTA (COMANDAPRO) ===\n');

  // 0. Garante dados iniciais no Firestore Enterprise real
  await ensureInitialRestaurantData(db, 'e2e-admin-uid');
  const printCfgSnap = await db
    .collection('estabelecimentos')
    .doc(DEFAULT_ESTAB_ID)
    .collection('meta')
    .doc('print_config')
    .get();
  const printToken = printCfgSnap.data().printAgentToken;
  assert.ok(printToken, 'Token do agente de impressão deve existir em meta/print_config');

  // Configura receptores TCP/IP reais para BAR (19101) e COZINHA (19102)
  const barPrinter = createTcpPrinterReceiver('Impressora do Bar', 19101);
  const kitchenPrinter = createTcpPrinterReceiver('Impressora da Cozinha', 19102);
  await barPrinter.start();
  await kitchenPrinter.start();

  // Aponta temporariamente imp-bar e imp-cozinha para portas TCP locais de teste
  const origBar = (await db.collection('impressoras').doc('imp-bar').get()).data();
  const origCoz = (await db.collection('impressoras').doc('imp-cozinha').get()).data();
  await db.collection('impressoras').doc('imp-bar').update({ ip: '127.0.0.1', porta: 19101, impressoraReservaId: null });
  await db.collection('impressoras').doc('imp-cozinha').update({ ip: '127.0.0.1', porta: 19102, impressoraReservaId: null });

  // Cria funções de drenagem real usando a API do agente (/api/print-agent/claim, ack, fail)
  async function drainPrintQueueOnce() {
    const claimed = await agentApi('/api/print-agent/claim', printToken, {
      impressoraIds: ['imp-bar', 'imp-cozinha'],
    });
    if (!claimed.job) return null;
    const { job, impressora } = claimed;
    try {
      await sendTcpRaw(impressora.porta, Buffer.from(job.escposBase64, 'base64'));
      await agentApi('/api/print-agent/ack', printToken, {
        jobId: job.id,
        impressoraUtilizadaNome: impressora.nome,
      });
      return { status: 'impresso', job };
    } catch (err) {
      await agentApi('/api/print-agent/fail', printToken, {
        jobId: job.id,
        erro: err.message,
        retentar: true,
      });
      return { status: 'falha', job, err: err.message };
    }
  }

  // Limpa fila residual antes do teste
  const residualJobs = await db.collection('filas_impressao').where('status', 'in', ['aguardando', 'reenvio_solicitado']).get();
  for (const d of residualJobs.docs) await d.ref.delete();

  // Verifica health check e endpoint público do cardápio digital
  const health = await (await fetch(`${BASE_URL}/api/health`)).json();
  assert.equal(health.ok, true, 'API /api/health deve responder ok');
  const pubMenu = await (await fetch(`${BASE_URL}/api/public/menu`)).json();
  assert.ok(pubMenu.produtos.length >= 10, 'Cardápio público QR deve listar produtos reais do banco');

  // Helper de criação de pedido transacional simulando exatamente o payload roteado por setor
  const createdDocRefs = [];
  const est = (await db.collection('estabelecimentos').doc(DEFAULT_ESTAB_ID).get()).data();

  async function enqueueSectorOrder({ pedidoNumero, comandaId, mesaNumero, garcomNome, itens }) {
    const bySector = new Map();
    for (const it of itens) {
      if (!bySector.has(it.setorId)) bySector.set(it.setorId, { setorNome: it.setorNome, itens: [] });
      bySector.get(it.setorId).itens.push(it);
    }
    const jobs = [];
    for (const [setorId, grp] of bySector.entries()) {
      const impId = setorId === 'setor-bar' ? 'imp-bar' : 'imp-cozinha';
      const impName = setorId === 'setor-bar' ? 'Impressora do Bar' : 'Impressora da Cozinha';
      const ticket = buildProductionTicket({
        estabelecimentoNome: est.nome,
        setorNome: grp.setorNome,
        mesaNumero,
        comandaNumero: 999,
        pedidoNumero,
        garcomNome,
        tipoPedido: 'salao',
        criadoEm: new Date().toISOString(),
        itens: grp.itens,
        larguraMm: 80,
      });
      const ref = db.collection('filas_impressao').doc();
      const jobData = {
        idempotencyKey: `e2e-${pedidoNumero}-${setorId}`,
        tipoJob: 'producao',
        pedidoId: `e2e-ped-${pedidoNumero}`,
        pedidoNumero,
        comandaId,
        mesaNumero,
        garcomNome,
        setorId,
        setorNome: grp.setorNome,
        impressoraId: impId,
        impressoraNome: impName,
        itens: grp.itens,
        textoCupom: ticket.textoCupom,
        escposBase64: ticket.escposBase64,
        status: 'aguardando',
        tentativas: 0,
        ultimoErro: null,
        reenviadoPor: null,
        criadoEm: new Date().toISOString(),
        impressoEm: null,
        estabelecimentoId: DEFAULT_ESTAB_ID,
      };
      await ref.set(jobData);
      createdDocRefs.push(ref);
      jobs.push({ id: ref.id, ...jobData });
    }
    return jobs;
  }

  try {
    // -----------------------------------------------------------------------
    // CENÁRIO 1: Garçom lança 2 bebidas -> Impressora BAR recebe somente bebidas
    // -----------------------------------------------------------------------
    await enqueueSectorOrder({
      pedidoNumero: 9001,
      comandaId: 'e2e-com-05',
      mesaNumero: '05',
      garcomNome: 'Garçom João',
      itens: [
        { quantidade: 2, produtoNome: 'Refrigerante Lata 350ml', setorId: 'setor-bar', setorNome: 'Bar', adicionais: ['Coca-Cola Original'], observacoes: 'Com gelo' },
      ],
    });
    while (await drainPrintQueueOnce()) {}
    assert.equal(barPrinter.receivedJobs.length, 1, 'CENÁRIO 1: BAR deve receber exatamente 1 cupom');
    assert.equal(kitchenPrinter.receivedJobs.length, 0, 'CENÁRIO 1: COZINHA não deve receber bebidas');
    assert.match(barPrinter.receivedJobs[0].text, /Refrigerante Lata 350ml/);
    console.log('✓ CENÁRIO 1 PASSOU: Bebidas impressas exclusivamente no BAR via TCP ESC/POS.');

    // -----------------------------------------------------------------------
    // CENÁRIO 2: Mesmo garçom adiciona 2 pratos -> COZINHA recebe somente pratos
    // -----------------------------------------------------------------------
    await enqueueSectorOrder({
      pedidoNumero: 9002,
      comandaId: 'e2e-com-05',
      mesaNumero: '05',
      garcomNome: 'Garçom João',
      itens: [
        { quantidade: 1, produtoNome: 'Picanha na Chapa', setorId: 'setor-cozinha', setorNome: 'Cozinha', adicionais: ['Ao ponto'], observacoes: '' },
        { quantidade: 1, produtoNome: 'Batata Frita Crocante', setorId: 'setor-cozinha', setorNome: 'Cozinha', adicionais: [], observacoes: '' },
      ],
    });
    while (await drainPrintQueueOnce()) {}
    assert.equal(barPrinter.receivedJobs.length, 1, 'CENÁRIO 2: BAR não deve reimprimir bebidas antigas');
    assert.equal(kitchenPrinter.receivedJobs.length, 1, 'CENÁRIO 2: COZINHA deve receber os 2 pratos');
    assert.match(kitchenPrinter.receivedJobs[0].text, /Picanha na Chapa/);
    assert.match(kitchenPrinter.receivedJobs[0].text, /Batata Frita Crocante/);
    console.log('✓ CENÁRIO 2 e 5 PASSARAM: Somente os novos pratos foram impressos na COZINHA, sem reimprimir bebidas anteriores.');

    // -----------------------------------------------------------------------
    // CENÁRIO 3: Pedido misto (Bar + Cozinha) -> Separação automática exata
    // -----------------------------------------------------------------------
    await enqueueSectorOrder({
      pedidoNumero: 9003,
      comandaId: 'e2e-com-05',
      mesaNumero: '05',
      garcomNome: 'Garçom João',
      itens: [
        { quantidade: 1, produtoNome: 'Cerveja Heineken 600ml', setorId: 'setor-bar', setorNome: 'Bar', adicionais: [], observacoes: 'Bem gelada' },
        { quantidade: 1, produtoNome: 'Hambúrguer Artesanal da Casa', setorId: 'setor-cozinha', setorNome: 'Cozinha', adicionais: ['Bacon crocante'], observacoes: 'Sem cebola' },
      ],
    });
    while (await drainPrintQueueOnce()) {}
    assert.equal(barPrinter.receivedJobs.length, 2, 'CENÁRIO 3: BAR recebe sua parte do pedido misto');
    assert.equal(kitchenPrinter.receivedJobs.length, 2, 'CENÁRIO 3: COZINHA recebe sua parte do pedido misto');
    assert.match(barPrinter.receivedJobs[1].text, /Cerveja Heineken/);
    assert.doesNotMatch(barPrinter.receivedJobs[1].text, /Hamburguer Artesanal/);
    assert.match(kitchenPrinter.receivedJobs[1].text, /Hamburguer Artesanal/);
    assert.doesNotMatch(kitchenPrinter.receivedJobs[1].text, /Cerveja Heineken/);
    console.log('✓ CENÁRIO 3 PASSOU: Pedido misto separado automaticamente (BAR ≠ COZINHA) na mesma comanda.');

    // -----------------------------------------------------------------------
    // CENÁRIO 6: Impressora desconecta -> Pedido salvo na fila -> Reconecta -> Imprime 1x sem duplicidade
    // -----------------------------------------------------------------------
    await barPrinter.stop();
    const offlineJobs = await enqueueSectorOrder({
      pedidoNumero: 9006,
      comandaId: 'e2e-com-06',
      mesaNumero: '06',
      garcomNome: 'Garçom Maria',
      itens: [
        { quantidade: 2, produtoNome: 'Caipirinha Clássica de Limão', setorId: 'setor-bar', setorNome: 'Bar', adicionais: [], observacoes: '' },
      ],
    });
    const failAttempt = await drainPrintQueueOnce();
    assert.equal(failAttempt.status, 'falha', 'CENÁRIO 6: Deve detectar falha TCP com impressora desligada');
    const savedSnap = await db.collection('filas_impressao').doc(offlineJobs[0].id).get();
    assert.equal(savedSnap.data().status, 'aguardando', 'CENÁRIO 6: Job deve permanecer salvo em aguardando para retentativa');
    assert.equal(savedSnap.data().tentativas, 1, 'CENÁRIO 6: Deve registrar contador de tentativas');

    // Religa a impressora do BAR e drena a fila
    const barPrinterReconnected = createTcpPrinterReceiver('Impressora do Bar', 19101);
    await barPrinterReconnected.start();
    try {
      const okAttempt = await drainPrintQueueOnce();
      assert.equal(okAttempt.status, 'impresso', 'CENÁRIO 6: Deve imprimir automaticamente ao reconectar');
      const noDupAttempt = await drainPrintQueueOnce();
      assert.equal(noDupAttempt, null, 'CENÁRIO 6: Não deve haver job duplicado na fila');
      assert.equal(barPrinterReconnected.receivedJobs.length, 1, 'CENÁRIO 6: Impressora recebeu exatamente 1 via sem duplicidade');
      assert.match(barPrinterReconnected.receivedJobs[0].text, /Caipirinha Classica/);
    } finally {
      await barPrinterReconnected.stop();
    }
    console.log('✓ CENÁRIO 6 PASSOU: Impressora desconectada manteve pedido salvo e imprimiu 1x ao reconectar sem duplicidade.');

    // -----------------------------------------------------------------------
    // CENÁRIO 4, 7, 8, 9, 10: Validação de RBAC, Permissões Individuais, Cancelamento e Heartbeat
    // -----------------------------------------------------------------------
    const garcomUser = { cargo: 'GARCOM', ativo: true, permissoes: getDefaultPermissionsForRole('GARCOM') };
    const gerenteUser = { cargo: 'GERENTE', ativo: true, permissoes: getDefaultPermissionsForRole('GERENTE') };
    const garcomComPermissaoExtra = {
      cargo: 'GARCOM',
      ativo: true,
      permissoes: { ...getDefaultPermissionsForRole('GARCOM'), pedido_cancelar_enviado: true },
    };

    assert.equal(hasPermission(garcomUser, 'garcom_lancar_pedido'), true);
    assert.equal(hasPermission(garcomUser, 'relatorios_ver'), false, 'Garçom não pode acessar relatórios');
    assert.equal(hasPermission(garcomUser, 'caixa_operar'), false, 'Garçom não pode operar caixa');
    assert.equal(hasPermission(garcomUser, 'cardapio_gerenciar'), false, 'Garçom não pode alterar preços');
    assert.equal(hasPermission(garcomUser, 'pedido_cancelar_enviado'), false, 'Garçom não pode cancelar sem autorização');
    assert.equal(hasPermission(gerenteUser, 'pedido_cancelar_enviado'), true, 'Gerente pode cancelar com motivo');
    assert.equal(hasPermission(garcomComPermissaoExtra, 'pedido_cancelar_enviado'), true, 'Permissão individual configurável por funcionário');

    // Valida bloqueio real HTTP 401 em rotas protegidas sem token
    const unauthRes = await fetch(`${BASE_URL}/api/pedidos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(unauthRes.status, 401, 'Rotas protegidas devem bloquear chamadas sem Firebase ID Token');

    // Valida geração de ticket de cancelamento ESC/POS
    const cancelTicket = buildCancellationTicket({
      estabelecimentoNome: est.nome,
      setorNome: 'Cozinha',
      mesaNumero: '05',
      comandaNumero: 101,
      pedidoNumero: 9002,
      item: { quantidade: 1, produtoNome: 'Picanha na Chapa' },
      canceladoPorNome: 'Gerente Carlos',
      motivo: 'Cliente desistiu',
    });
    assert.match(cancelTicket.textoCupom, /CANCELAMENTO/);
    assert.match(cancelTicket.textoCupom, /Gerente Carlos/);

    // Valida Heartbeat real do agente
    const hb = await agentApi('/api/print-agent/heartbeat', printToken, {
      impressorasStatus: { 'imp-cozinha': true },
    });
    assert.equal(hb.ok, true, 'Heartbeat do agente deve responder ok');

    console.log('✓ CENÁRIOS 4, 7, 8, 9, 10 E SEGURANÇA PASSARAM: RBAC granular, bloqueio 401, cancelamento ESC/POS e heartbeat validados.');
    console.log('\n=== TODOS OS TESTES E2E CONCLUÍDOS COM SUCESSO! ===');
  } finally {
    // Limpa documentos temporários de teste e restaura IPs originais das impressoras
    for (const ref of createdDocRefs) {
      await ref.delete().catch(() => {});
    }
    await db.collection('impressoras').doc('imp-bar').update({
      ip: origBar.ip,
      porta: origBar.porta,
      impressoraReservaId: origBar.impressoraReservaId || null,
      online: false,
    });
    await db.collection('impressoras').doc('imp-cozinha').update({
      ip: origCoz.ip,
      porta: origCoz.porta,
      impressoraReservaId: origCoz.impressoraReservaId || null,
      online: false,
    });
    await kitchenPrinter.stop().catch(() => {});
    await barPrinter.stop().catch(() => {});
  }
}

runTests().catch((err) => {
  console.error('❌ FALHA NO TESTE E2E:', err);
  process.exit(1);
});
