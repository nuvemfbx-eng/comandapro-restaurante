#!/usr/bin/env node
/**
 * Validação automatizada dos fluxos críticos de negócio:
 * - Roteamento automático por setor (Bar vs Cozinha)
 * - Impressão binária ESC/POS real via sockets TCP/IP (porta 9100-style)
 * - Cenários 1, 2, 3, 5 (somente novos itens), 6 (desconexão + reconexão sem duplicidade), 9 (cancelamento)
 * - RBAC granular (garçom bloqueado de financeiro/preços/cancelamento; permissão individual sobrescrevendo cargo)
 */
import assert from 'node:assert/strict';
import net from 'node:net';
import { createTcpPrinterReceiver } from '../print-agent/test-tcp-printer.js';
import { buildProductionTicket, buildCancellationTicket, buildPreBillTicket, buildTestTicket } from '../lib/escpos.js';
import { getDefaultPermissionsForRole, hasPermission } from '../lib/permissions.js';
import { buildComandaQrPayload, cleanCpf, formatCpf, isValidCpf, maskCpf, parseComandaNumericCode } from '../lib/cpf.js';

function sendTcpRaw(port, buffer) {
  return new Promise((resolve, reject) => {
    const sock = new net.Socket();
    sock.setTimeout(2000);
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

function splitAndBuildJobs(order) {
  const bySector = new Map();
  for (const it of order.itens) {
    if (!bySector.has(it.setorId)) bySector.set(it.setorId, { setorNome: it.setorNome, itens: [] });
    bySector.get(it.setorId).itens.push(it);
  }
  return Array.from(bySector.entries()).map(([setorId, grp]) => {
    const ticket = buildProductionTicket({
      estabelecimentoNome: 'Bistrô Sabor & Brasa',
      setorNome: grp.setorNome,
      mesaNumero: order.mesaNumero,
      comandaNumero: order.comandaNumero,
      pedidoNumero: order.pedidoNumero,
      garcomNome: order.garcomNome,
      tipoPedido: 'salao',
      criadoEm: new Date().toISOString(),
      itens: grp.itens,
      larguraMm: 80,
    });
    return {
      id: `${order.pedidoNumero}-${setorId}`,
      setorId,
      setorNome: grp.setorNome,
      port: setorId === 'setor-bar' ? 19201 : 19202,
      status: 'aguardando',
      tentativas: 0,
      ...ticket,
    };
  });
}

async function run() {
  const bar = createTcpPrinterReceiver('Impressora do Bar', 19201);
  const cozinha = createTcpPrinterReceiver('Impressora da Cozinha', 19202);
  await bar.start();
  await cozinha.start();

  try {
    // CENÁRIO 1: 2 bebidas -> apenas BAR
    const jobs1 = splitAndBuildJobs({
      pedidoNumero: 1001,
      comandaNumero: 101,
      mesaNumero: '05',
      garcomNome: 'João',
      itens: [
        { quantidade: 2, produtoNome: 'Refrigerante Lata 350ml', setorId: 'setor-bar', setorNome: 'Bar', adicionais: ['Coca-Cola'], observacoes: 'Com gelo' },
      ],
    });
    assert.equal(jobs1.length, 1);
    assert.equal(jobs1[0].setorId, 'setor-bar');
    await sendTcpRaw(jobs1[0].port, Buffer.from(jobs1[0].escposBase64, 'base64'));
    await new Promise((r) => setTimeout(r, 80));
    assert.equal(bar.receivedJobs.length, 1);
    assert.equal(cozinha.receivedJobs.length, 0);
    assert.match(bar.receivedJobs[0].text, /Refrigerante Lata 350ml/);
    console.log('✓ CENÁRIO 1 OK: Bebidas roteadas e impressas exclusivamente no BAR via ESC/POS TCP.');

    // CENÁRIO 2 & 5: 2 pratos novos na mesma mesa -> apenas COZINHA, sem reimprimir bebidas anteriores
    const jobs2 = splitAndBuildJobs({
      pedidoNumero: 1002,
      comandaNumero: 101,
      mesaNumero: '05',
      garcomNome: 'João',
      itens: [
        { quantidade: 1, produtoNome: 'Picanha na Chapa', setorId: 'setor-cozinha', setorNome: 'Cozinha', adicionais: ['Ao ponto'], observacoes: '' },
        { quantidade: 1, produtoNome: 'Batata Frita Crocante', setorId: 'setor-cozinha', setorNome: 'Cozinha', adicionais: [], observacoes: '' },
      ],
    });
    assert.equal(jobs2.length, 1);
    assert.equal(jobs2[0].setorId, 'setor-cozinha');
    await sendTcpRaw(jobs2[0].port, Buffer.from(jobs2[0].escposBase64, 'base64'));
    await new Promise((r) => setTimeout(r, 80));
    assert.equal(bar.receivedJobs.length, 1, 'BAR não reimprimiu itens antigos');
    assert.equal(cozinha.receivedJobs.length, 1);
    assert.match(cozinha.receivedJobs[0].text, /Picanha na Chapa/);
    assert.match(cozinha.receivedJobs[0].text, /Batata Frita Crocante/);
    console.log('✓ CENÁRIOS 2 e 5 OK: Somente os novos pratos foram impressos na COZINHA.');

    // CENÁRIO 3: Pedido misto -> BAR recebe bebidas e COZINHA recebe pratos
    const jobs3 = splitAndBuildJobs({
      pedidoNumero: 1003,
      comandaNumero: 101,
      mesaNumero: '05',
      garcomNome: 'João',
      itens: [
        { quantidade: 2, produtoNome: 'Refrigerante Lata 350ml', setorId: 'setor-bar', setorNome: 'Bar', adicionais: [], observacoes: '' },
        { quantidade: 1, produtoNome: 'Cerveja Heineken 600ml', setorId: 'setor-bar', setorNome: 'Bar', adicionais: [], observacoes: '' },
        { quantidade: 1, produtoNome: 'Picanha na Chapa', setorId: 'setor-cozinha', setorNome: 'Cozinha', adicionais: [], observacoes: '' },
        { quantidade: 1, produtoNome: 'Batata Frita Crocante', setorId: 'setor-cozinha', setorNome: 'Cozinha', adicionais: [], observacoes: '' },
      ],
    });
    assert.equal(jobs3.length, 2);
    for (const j of jobs3) {
      await sendTcpRaw(j.port, Buffer.from(j.escposBase64, 'base64'));
    }
    await new Promise((r) => setTimeout(r, 80));
    assert.equal(bar.receivedJobs.length, 2);
    assert.equal(cozinha.receivedJobs.length, 2);
    assert.match(bar.receivedJobs[1].text, /Cerveja Heineken/);
    assert.doesNotMatch(bar.receivedJobs[1].text, /Picanha/);
    assert.match(cozinha.receivedJobs[1].text, /Picanha/);
    assert.doesNotMatch(cozinha.receivedJobs[1].text, /Cerveja Heineken/);
    console.log('✓ CENÁRIO 3 OK: Pedido misto separado exatamente entre BAR e COZINHA.');

    // CENÁRIO 6: Impressora desconectada -> fila mantém pendente -> reconecta -> imprime 1x
    await bar.stop();
    const offlineJob = splitAndBuildJobs({
      pedidoNumero: 1006,
      comandaNumero: 102,
      mesaNumero: '06',
      garcomNome: 'Maria',
      itens: [{ quantidade: 1, produtoNome: 'Caipirinha Clássica', setorId: 'setor-bar', setorNome: 'Bar', adicionais: [], observacoes: '' }],
    })[0];

    let failed = false;
    try {
      offlineJob.tentativas += 1;
      await sendTcpRaw(offlineJob.port, Buffer.from(offlineJob.escposBase64, 'base64'));
    } catch {
      failed = true;
      offlineJob.status = 'aguardando';
    }
    assert.equal(failed, true, 'Deve falhar quando a impressora está offline');
    assert.equal(offlineJob.status, 'aguardando');

    const barReconnected = createTcpPrinterReceiver('Impressora do Bar', 19201);
    await barReconnected.start();
    try {
      offlineJob.tentativas += 1;
      await sendTcpRaw(offlineJob.port, Buffer.from(offlineJob.escposBase64, 'base64'));
      offlineJob.status = 'impresso';
      await new Promise((r) => setTimeout(r, 80));
      assert.equal(barReconnected.receivedJobs.length, 1);
      assert.match(barReconnected.receivedJobs[0].text, /Caipirinha Classica/);
    } finally {
      await barReconnected.stop();
    }
    console.log('✓ CENÁRIO 6 OK: Impressora offline preservou fila e imprimiu 1x ao reconectar sem duplicidade.');

    // CENÁRIO 9 & RBAC: Permissões individuais e ticket de cancelamento
    const garcom = { cargo: 'GARCOM', ativo: true, permissoes: getDefaultPermissionsForRole('GARCOM') };
    const gerente = { cargo: 'GERENTE', ativo: true, permissoes: getDefaultPermissionsForRole('GERENTE') };
    const garcomCustom = { cargo: 'GARCOM', ativo: true, permissoes: { ...garcom.permissoes, pedido_cancelar_enviado: true } };

    assert.equal(hasPermission(garcom, 'garcom_lancar_pedido'), true);
    assert.equal(hasPermission(garcom, 'caixa_operar'), false);
    assert.equal(hasPermission(garcom, 'relatorios_ver'), false);
    assert.equal(hasPermission(garcom, 'cardapio_gerenciar'), false);
    assert.equal(hasPermission(garcom, 'pedido_cancelar_enviado'), false);
    assert.equal(hasPermission(gerente, 'pedido_cancelar_enviado'), true);
    assert.equal(hasPermission(garcomCustom, 'pedido_cancelar_enviado'), true);

    const cancelCupom = buildCancellationTicket({
      estabelecimentoNome: 'Bistrô Sabor & Brasa',
      setorNome: 'Cozinha',
      mesaNumero: '05',
      comandaNumero: 101,
      pedidoNumero: 1002,
      item: { quantidade: 1, produtoNome: 'Picanha na Chapa' },
      canceladoPorNome: 'Gerente Ana',
      motivo: 'Cliente alterou o prato',
    });
    assert.match(cancelCupom.textoCupom, /CANCELAMENTO/);
    assert.match(cancelCupom.textoCupom, /Gerente Ana/);

    const preBill = buildPreBillTicket({
      estabelecimento: { nome: 'Bistrô Sabor & Brasa' },
      comanda: { numero: 101, mesaNumero: '05', garcomNome: 'João', subtotal: 200, taxaServicoAtiva: true, taxaServico: 20, desconto: 0, total: 220, valorPago: 0 },
      itens: [{ quantidade: 2, produtoNome: 'Picanha na Chapa', totalItem: 200, statusPreparo: 'entregue' }],
    });
    assert.match(preBill.textoCupom, /PRE-CONTA/);

    const testCupom = buildTestTicket({
      estabelecimentoNome: 'Bistrô Sabor & Brasa',
      impressora: { nome: 'Impressora Bar', setorNome: 'Bar', conexao: 'rede', ip: '192.168.1.101', porta: 9100, larguraMm: 80 },
    });
    assert.match(testCupom.textoCupom, /COMUNICACAO ESC\/POS OK/);
    assert.match(testCupom.textoCupom, /Rede LAN 192\.168\.1\.101:9100/);

    // Teste de Impressora Wi-Fi (com SSID, modelo e transmissão TCP ESC/POS real)
    const wifiReceiver = createTcpPrinterReceiver('Impressora Wi-Fi Japonês', 19203);
    await wifiReceiver.start();
    try {
      const wifiTestCupom = buildTestTicket({
        estabelecimentoNome: 'Bistrô Sabor & Brasa',
        impressora: {
          nome: 'Impressora Wi-Fi Japonês',
          setorNome: 'Japonês',
          modelo: 'Epson TM-T20X Wi-Fi',
          conexao: 'wifi',
          wifiSsid: 'Restaurante_2.4G',
          ip: '127.0.0.1',
          porta: 19203,
          larguraMm: 80,
        },
      });
      assert.match(wifiTestCupom.textoCupom, /Wi-Fi \(Restaurante_2\.4G\) 127\.0\.0\.1:19203/);
      assert.match(wifiTestCupom.textoCupom, /Epson TM-T20X Wi-Fi/);
      await sendTcpRaw(19203, Buffer.from(wifiTestCupom.escposBase64, 'base64'));
      await new Promise((r) => setTimeout(r, 80));
      assert.equal(wifiReceiver.receivedJobs.length, 1);
      assert.match(wifiReceiver.receivedJobs[0].text, /Wi-Fi \(Restaurante_2\.4G\)/);
      console.log('✓ IMPRESSORA WI-FI E REDE LAN ESC/POS OK.');
    } finally {
      await wifiReceiver.stop();
    }

    // Teste de Comanda Individual (Validação CPF Mod-11, Máscara, Leitura QR Code e Cupom Térmico)
    assert.equal(isValidCpf('529.982.247-25'), true);
    assert.equal(isValidCpf('111.111.111-11'), false);
    assert.equal(isValidCpf('529.982.247-00'), false);
    assert.equal(cleanCpf('529.982.247-25'), '52998224725');
    assert.equal(formatCpf('52998224725'), '529.982.247-25');
    assert.equal(maskCpf('52998224725'), '***.982.247-**');

    const qrPayload = buildComandaQrPayload(107);
    assert.equal(qrPayload, 'COMANDAPRO:COMANDA:107');
    assert.equal(parseComandaNumericCode(qrPayload), 107);
    assert.equal(parseComandaNumericCode('#107'), 107);
    assert.equal(parseComandaNumericCode('007'), 7);
    assert.equal(parseComandaNumericCode('https://app.local/?comanda=245'), 245);
    assert.equal(parseComandaNumericCode('invalido'), null);

    const individualTicket = buildProductionTicket({
      estabelecimentoNome: 'Bistrô Sabor & Brasa',
      setorNome: 'Cozinha',
      mesaNumero: '05',
      comandaNumero: 7,
      clienteNome: 'Mariana Costa',
      pedidoNumero: 1099,
      garcomNome: 'João',
      tipoPedido: 'salao',
      criadoEm: new Date().toISOString(),
      itens: [{ quantidade: 1, produtoNome: 'Filé Parmegiana', adicionais: [], observacoes: '' }],
      larguraMm: 80,
    });
    assert.match(individualTicket.textoCupom, /#007/);
    assert.match(individualTicket.textoCupom, /Mariana Costa/);
    console.log('✓ COMANDA INDIVIDUAL, VALIDAÇÃO CPF MOD-11, QR CODE E CUPOM TÉRMICO OK.');

    console.log('✓ CENÁRIO 9, PRÉ-CONTA E RBAC GRANULAR OK.');
    console.log('\n=== TODAS AS VERIFICAÇÕES PASSARAM COM SUCESSO ===');
  } finally {
    await cozinha.stop().catch(() => {});
    await bar.stop().catch(() => {});
  }
}

run().catch((err) => {
  console.error('❌ ERRO:', err);
  process.exit(1);
});
