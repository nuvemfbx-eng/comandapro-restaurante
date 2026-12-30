/**
 * Gerador real de comandos binários ESC/POS (80 mm / 58 mm) + texto formatado
 * compatível com impressoras térmicas Epson, Elgin, Bematech, Daruma e Sweda.
 */

const ESC = 0x1b;
const GS = 0x1d;

function formatDateTimeSP(iso) {
  const d = iso ? new Date(iso) : new Date();
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(d);
}

function formatMoney(v) {
  return `R$ ${(Number(v) || 0).toFixed(2).replace('.', ',')}`;
}

function normalizeEscPosText(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7E\n]/g, ' ');
}

function padRight(str, len) {
  const s = String(str || '');
  return s.length >= len ? s.slice(0, len) : s + ' '.repeat(len - s.length);
}

function lineLR(left, right, width) {
  const l = String(left || '');
  const r = String(right || '');
  const space = Math.max(1, width - l.length - r.length);
  return l + ' '.repeat(space) + r;
}

function wrapText(text, width, indent = '') {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = indent;
  for (const w of words) {
    if ((cur + w).length > width && cur.trim().length > 0) {
      lines.push(cur.trimEnd());
      cur = indent + w + ' ';
    } else {
      cur += w + ' ';
    }
  }
  if (cur.trim().length > 0) lines.push(cur.trimEnd());
  return lines;
}

class EscPosBuilder {
  constructor(widthCols = 48) {
    this.width = widthCols;
    this.chunks = [];
    this.previewLines = [];
    // ESC @ (Initialize printer)
    this.raw([ESC, 0x40]);
    // ESC t 3 (PC860 Portuguese code page)
    this.raw([ESC, 0x74, 0x03]);
  }

  raw(bytes) {
    this.chunks.push(Buffer.from(bytes));
    return this;
  }

  align(mode) {
    // 0: left, 1: center, 2: right
    this.raw([ESC, 0x61, mode]);
    return this;
  }

  bold(on) {
    this.raw([ESC, 0x45, on ? 1 : 0]);
    return this;
  }

  size(doubleWidth, doubleHeight) {
    const n = (doubleWidth ? 0x10 : 0) | (doubleHeight ? 0x01 : 0);
    this.raw([GS, 0x21, n]);
    return this;
  }

  text(line = '') {
    const clean = normalizeEscPosText(line);
    this.chunks.push(Buffer.from(clean + '\n', 'ascii'));
    this.previewLines.push(String(line));
    return this;
  }

  divider(char = '-') {
    return this.text(char.repeat(this.width));
  }

  feed(lines = 3) {
    this.raw([ESC, 0x64, lines]);
    return this;
  }

  cut() {
    // GS V B 0 (Partial cut with feed)
    this.raw([GS, 0x56, 0x42, 0x00]);
    return this;
  }

  build() {
    const buffer = Buffer.concat(this.chunks);
    return {
      textoCupom: this.previewLines.join('\n'),
      escposBase64: buffer.toString('base64'),
    };
  }
}

export function buildProductionTicket({
  estabelecimentoNome,
  setorNome,
  mesaNumero,
  comandaNumero,
  clienteNome,
  pedidoNumero,
  garcomNome,
  tipoPedido,
  criadoEm,
  itens,
  larguraMm = 80,
  reimpressao = false,
  reenviadoPor = null,
}) {
  const width = larguraMm === 58 ? 32 : 48;
  const b = new EscPosBuilder(width);

  b.align(1).bold(true).text((estabelecimentoNome || 'RESTAURANTE').toUpperCase());
  if (reimpressao) {
    b.text(`*** REIMPRESSAO (${reenviadoPor || 'AUTORIZADA'}) ***`);
  }
  b.size(true, true).text(`SETOR: ${String(setorNome || 'GERAL').toUpperCase()}`);
  b.size(false, false).bold(false).divider('=');

  b.align(0).bold(true).size(true, true);
  const localLabel =
    tipoPedido === 'delivery'
      ? `DELIVERY #${pedidoNumero}`
      : tipoPedido === 'retirada'
      ? `RETIRADA #${pedidoNumero}`
      : `MESA ${mesaNumero || 'AVULSA'}`;
  b.text(localLabel);
  b.size(false, false).bold(false);

  const cmdStr = comandaNumero ? `#${String(comandaNumero).padStart(3, '0')}` : '-';
  b.bold(true).text(lineLR(`Comanda: ${cmdStr}`, `Pedido: #${pedidoNumero || '-'}`, width)).bold(false);
  if (clienteNome) {
    b.text(`Cliente: ${clienteNome}`);
  }
  b.text(`Garcom: ${garcomNome || 'Atendente'}`);
  b.text(`Data/Hora: ${formatDateTimeSP(criadoEm)}`);
  b.divider('-');

  for (const item of itens) {
    b.bold(true);
    const title = `${item.quantidade}x ${item.produtoNome}${item.variacaoNome ? ` (${item.variacaoNome})` : ''}`;
    for (const ln of wrapText(title, width)) {
      b.text(ln);
    }
    b.bold(false);

    if (Array.isArray(item.adicionais) && item.adicionais.length > 0) {
      for (const ad of item.adicionais) {
        const adText = typeof ad === 'string' ? ad : `${ad.nome}`;
        for (const ln of wrapText(`+ ${adText}`, width, '   ')) {
          b.text(ln);
        }
      }
    }

    if (item.observacoes) {
      b.bold(true);
      for (const ln of wrapText(`OBS: ${item.observacoes}`, width, '   ')) {
        b.text(ln);
      }
      b.bold(false);
    }
    b.text('');
  }

  b.divider('=');
  b.align(1).text(`Total de itens neste setor: ${itens.reduce((acc, i) => acc + (i.quantidade || 1), 0)}`);
  b.text('--- NAO E DOCUMENTO FISCAL ---');
  b.feed(4).cut();

  return b.build();
}

export function buildCancellationTicket({
  estabelecimentoNome,
  setorNome,
  mesaNumero,
  comandaNumero,
  pedidoNumero,
  item,
  canceladoPorNome,
  motivo,
  larguraMm = 80,
}) {
  const width = larguraMm === 58 ? 32 : 48;
  const b = new EscPosBuilder(width);

  b.align(1).bold(true).size(true, true).text('*** CANCELAMENTO ***');
  b.size(false, false).text(`SETOR: ${String(setorNome || '').toUpperCase()}`);
  b.text((estabelecimentoNome || 'RESTAURANTE').toUpperCase());
  b.bold(false).divider('=');

  b.align(0).bold(true).size(true, false).text(`MESA ${mesaNumero || '-'}  |  PEDIDO #${pedidoNumero}`);
  b.size(false, false).bold(false);
  b.text(`Comanda: #${comandaNumero || '-'}`);
  b.text(`Cancelado por: ${canceladoPorNome}`);
  b.text(`Data/Hora: ${formatDateTimeSP()}`);
  b.divider('-');

  b.bold(true).text(`CANCELAR: ${item.quantidade}x ${item.produtoNome}`);
  b.bold(false);
  if (motivo) {
    for (const ln of wrapText(`Motivo: ${motivo}`, width)) {
      b.text(ln);
    }
  }
  b.divider('=');
  b.align(1).text('INTERROMPER PREPARO IMEDIATAMENTE');
  b.feed(4).cut();
  return b.build();
}

export function buildPreBillTicket({
  estabelecimento,
  comanda,
  itens,
  larguraMm = 80,
}) {
  const width = larguraMm === 58 ? 32 : 48;
  const b = new EscPosBuilder(width);

  b.align(1).bold(true).size(true, false).text((estabelecimento?.nome || 'RESTAURANTE').toUpperCase());
  b.size(false, false).bold(false);
  if (estabelecimento?.cnpj) b.text(`CNPJ: ${estabelecimento.cnpj}`);
  if (estabelecimento?.endereco) {
    for (const ln of wrapText(estabelecimento.endereco, width)) b.text(ln);
  }
  b.divider('=');
  b.bold(true).text('CONFERENCIA DE CONTA (PRE-CONTA)').bold(false);
  b.align(0);
  const cmdFormatted = String(comanda.numero || '').padStart(3, '0');
  b.text(lineLR(`Mesa: ${comanda.mesaNumero || 'Avulsa'}`, `Comanda: #${cmdFormatted}`, width));
  if (comanda.clienteNome) {
    b.text(
      comanda.clienteCpfMascarado
        ? `Cliente: ${comanda.clienteNome} (${comanda.clienteCpfMascarado})`
        : `Cliente: ${comanda.clienteNome}`
    );
  }
  b.text(`Atendente: ${comanda.garcomNome || '-'}`);
  b.text(`Emissao: ${formatDateTimeSP()}`);
  b.divider('-');

  for (const item of itens) {
    if (item.statusPreparo === 'cancelado') continue;
    const desc = `${item.quantidade}x ${item.produtoNome}`;
    const val = formatMoney(item.totalItem);
    b.text(lineLR(padRight(desc, Math.max(10, width - val.length - 1)), val, width));
  }

  b.divider('-');
  b.text(lineLR('Subtotal:', formatMoney(comanda.subtotal), width));
  if (comanda.taxaServicoAtiva && comanda.taxaServico > 0) {
    b.text(lineLR('Taxa de Servico (opcional):', formatMoney(comanda.taxaServico), width));
  }
  if (comanda.desconto > 0) {
    b.text(lineLR('Desconto:', `-${formatMoney(comanda.desconto)}`, width));
  }
  b.bold(true).size(true, false).text(lineLR('TOTAL:', formatMoney(comanda.total), Math.floor(width / 2) || 24));
  b.size(false, false).bold(false);
  if (comanda.valorPago > 0) {
    b.text(lineLR('Ja Pago:', formatMoney(comanda.valorPago), width));
    b.bold(true).text(lineLR('Saldo Restante:', formatMoney(Math.max(0, comanda.total - comanda.valorPago)), width)).bold(false);
  }
  b.divider('=');
  b.align(1).text('Obrigado pela preferencia!');
  b.text('--- SEM VALOR FISCAL ---');
  b.feed(4).cut();
  return b.build();
}

export function buildTestTicket({ estabelecimentoNome, impressora }) {
  const width = impressora.larguraMm === 58 ? 32 : 48;
  const b = new EscPosBuilder(width);
  const conexaoLabel =
    impressora.conexao === 'wifi'
      ? `Wi-Fi${impressora.wifiSsid ? ` (${impressora.wifiSsid})` : ''} ${impressora.ip}:${impressora.porta || 9100}`
      : impressora.conexao === 'rede'
      ? `Rede LAN ${impressora.ip}:${impressora.porta || 9100}`
      : impressora.conexao === 'navegador'
      ? `PC / Navegador (${impressora.usbLabel || 'Driver do Sistema'})`
      : `USB (${impressora.usbLabel || impressora.usbDevice || 'Local'})`;

  b.align(1).bold(true).size(true, true).text('TESTE DE IMPRESSAO');
  b.size(false, false).bold(false).divider('=');
  b.align(0);
  b.text(`Estabelecimento: ${estabelecimentoNome || 'ComandaPro'}`);
  b.text(`Impressora: ${impressora.nome}`);
  if (impressora.modelo) b.text(`Modelo: ${impressora.modelo}`);
  b.text(`Setor: ${impressora.setorNome}`);
  b.text(`Conexao: ${conexaoLabel}`);
  b.text(`Largura: ${impressora.larguraMm} mm (${width} colunas)`);
  b.text(`Data/Hora: ${formatDateTimeSP()}`);
  b.divider('-');
  b.align(1).bold(true).text('COMUNICACAO ESC/POS OK!').bold(false);
  b.feed(4).cut();
  return b.build();
}
