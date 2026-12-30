import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { FileSpreadsheet, Printer, TrendingUp, Clock, DollarSign, Package } from 'lucide-react';
import { useRestaurant } from '../context/RestaurantContext';
import { FORMA_PAGAMENTO_LABELS, FormaPagamento, formatBRL, formatDateTimeBR } from '../types/domain';

export function RelatoriosPage() {
  const {
    comandas,
    itensPedido,
    pagamentos,
    despesas,
    estoque,
    movimentacoesEstoque,
    compras,
    notify,
  } = useRestaurant();

  const [tab, setTab] = useState<'vendas' | 'operacao' | 'financeiro' | 'estoque'>('vendas');
  const [dateFrom, setDateFrom] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return d.toISOString().slice(0, 10);
  });
  const [dateTo, setDateTo] = useState(() => new Date().toISOString().slice(0, 10));

  const inRange = (iso?: string | null) => {
    if (!iso) return false;
    const day = iso.slice(0, 10);
    return day >= dateFrom && day <= dateTo;
  };

  const itensRange = useMemo(() => itensPedido.filter((i) => inRange(i.criadoEm)), [itensPedido, dateFrom, dateTo]);
  const activeItens = useMemo(() => itensRange.filter((i) => i.statusPreparo !== 'cancelado'), [itensRange]);
  const canceledItens = useMemo(() => itensRange.filter((i) => i.statusPreparo === 'cancelado'), [itensRange]);
  const pagsRange = useMemo(() => pagamentos.filter((p) => inRange(p.criadoEm)), [pagamentos, dateFrom, dateTo]);
  const comandasRange = useMemo(() => comandas.filter((c) => inRange(c.abertaEm)), [comandas, dateFrom, dateTo]);
  const despesasRange = useMemo(() => despesas.filter((d) => d.dataVencimento >= dateFrom && d.dataVencimento <= dateTo), [despesas, dateFrom, dateTo]);

  // Metrics
  const faturamentoBruto = activeItens.reduce((a, i) => a + i.totalItem, 0);
  const taxasServico = comandasRange.reduce((a, c) => a + (c.taxaServico || 0), 0);
  const descontos = comandasRange.reduce((a, c) => a + (c.desconto || 0), 0);
  const cancelamentosValor = canceledItens.reduce((a, i) => a + i.totalItem, 0);
  const totalRecebido = pagsRange.reduce((a, p) => a + p.valor, 0);
  const totalDespesas = despesasRange.reduce((a, d) => a + d.valor, 0);
  const cmvTeorico = activeItens.reduce((a, i) => a + (i.custoUnitario || 0) * i.quantidade, 0);
  const comprasPeriodo = compras.filter((c) => inRange(c.criadoEm)).reduce((a, c) => a + c.total, 0);
  const resultadoOperacional = totalRecebido - totalDespesas - cmvTeorico;

  // Avg prep time
  const avgPrepMin = useMemo(() => {
    const withReady = activeItens.filter((i) => i.prontoEm && i.criadoEm);
    if (withReady.length === 0) return 0;
    const sum = withReady.reduce(
      (acc, i) => acc + Math.max(1, (new Date(i.prontoEm!).getTime() - new Date(i.criadoEm).getTime()) / 60000),
      0
    );
    return Math.round(sum / withReady.length);
  }, [activeItens]);

  const exportExcel = () => {
    const wb = XLSX.utils.book_new();

    const vendasSheet = activeItens.map((i) => ({
      DataHora: formatDateTimeBR(i.criadoEm),
      Pedido: i.pedidoNumero,
      Mesa: i.mesaNumero,
      Produto: i.produtoNome,
      Setor: i.setorNome,
      Garcom: i.garcomNome,
      Qtd: i.quantidade,
      Unitario: i.precoUnitario,
      Total: i.totalItem,
      CustoUnit: i.custoUnitario,
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(vendasSheet), 'Vendas');

    const pagSheet = pagsRange.map((p) => ({
      DataHora: formatDateTimeBR(p.criadoEm),
      Comanda: p.comandaId,
      Forma: FORMA_PAGAMENTO_LABELS[p.formaPagamento as FormaPagamento] || p.formaPagamento,
      Valor: p.valor,
      Pagador: p.pagadorLabel,
      Operador: p.usuarioNome,
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(pagSheet), 'Pagamentos');

    const cancelSheet = canceledItens.map((i) => ({
      DataHora: formatDateTimeBR(i.criadoEm),
      Mesa: i.mesaNumero,
      Produto: i.produtoNome,
      Valor: i.totalItem,
      CanceladoPor: i.canceladoPorNome,
      Motivo: i.motivoCancelamento,
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(cancelSheet), 'Cancelamentos');

    const estSheet = estoque.map((e) => ({
      Insumo: e.nome,
      Tipo: e.tipo,
      Unidade: e.unidade,
      SaldoAtual: e.quantidadeAtual,
      Minimo: e.estoqueMinimo,
      CustoUnit: e.custoUnitario,
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(estSheet), 'Estoque');

    XLSX.writeFile(wb, `ComandaPro_Relatorio_${dateFrom}_a_${dateTo}.xlsx`);
    notify('success', 'Relatório Excel (.xlsx) exportado!');
  };

  const exportPdfPrint = () => {
    window.print();
  };

  return (
    <div className="space-y-5">
      {/* Filter & Export Header */}
      <div className="cp-card no-print flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="cp-input w-40 py-1.5 text-xs"
          />
          <span className="text-xs text-slate-400">até</span>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="cp-input w-40 py-1.5 text-xs"
          />
        </div>

        <div className="flex gap-2">
          <button onClick={exportExcel} className="cp-btn-secondary text-xs">
            <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
            Exportar Excel (.xlsx)
          </button>
          <button onClick={exportPdfPrint} className="cp-btn-primary text-xs">
            <Printer className="h-4 w-4" />
            Exportar PDF / Imprimir
          </button>
        </div>
      </div>

      {/* Report Tabs */}
      <div className="no-print flex flex-wrap gap-2">
        {(
          [
            ['vendas', 'Vendas', TrendingUp],
            ['operacao', 'Operação & KDS', Clock],
            ['financeiro', 'Financeiro & DRE', DollarSign],
            ['estoque', 'Estoque & CMV', Package],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold ${
              tab === id
                ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                : 'border border-stone-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </div>

      {/* Tab: Vendas */}
      {tab === 'vendas' && (
        <div className="cp-card overflow-x-auto p-5">
          <h3 className="text-base font-extrabold">Relatório Detalhado de Vendas ({activeItens.length} itens)</h3>
          <table className="mt-4 w-full text-left text-xs">
            <thead>
              <tr className="border-b border-stone-200 text-slate-500 dark:border-slate-800">
                <th className="py-2 pr-3">Data/Hora</th>
                <th className="py-2 pr-3">Mesa / Ped</th>
                <th className="py-2 pr-3">Produto</th>
                <th className="py-2 pr-3">Setor</th>
                <th className="py-2 pr-3">Garçom</th>
                <th className="py-2 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 dark:divide-slate-800">
              {activeItens.slice(0, 100).map((i) => (
                <tr key={i.id}>
                  <td className="py-2 pr-3 font-mono text-[11px]">{formatDateTimeBR(i.criadoEm)}</td>
                  <td className="py-2 pr-3">Mesa {i.mesaNumero} (#{i.pedidoNumero})</td>
                  <td className="py-2 pr-3 font-semibold">{i.quantidade}x {i.produtoNome}</td>
                  <td className="py-2 pr-3">{i.setorNome}</td>
                  <td className="py-2 pr-3">{i.garcomNome}</td>
                  <td className="py-2 text-right font-mono font-bold">{formatBRL(i.totalItem)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Tab: Operação */}
      {tab === 'operacao' && (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="cp-card p-4">
              <p className="text-xs text-slate-500">Tempo Médio de Preparo</p>
              <p className="mt-1 font-mono text-2xl font-extrabold">{avgPrepMin} min</p>
            </div>
            <div className="cp-card p-4">
              <p className="text-xs text-slate-500">Itens Cancelados no Período</p>
              <p className="mt-1 font-mono text-2xl font-extrabold text-red-600">{canceledItens.length}</p>
            </div>
            <div className="cp-card p-4">
              <p className="text-xs text-slate-500">Comandas Atendidas</p>
              <p className="mt-1 font-mono text-2xl font-extrabold">{comandasRange.length}</p>
            </div>
          </div>

          <div className="cp-card p-5">
            <h3 className="text-sm font-extrabold">Histórico Auditável de Cancelamentos</h3>
            <div className="mt-3 space-y-2 text-xs">
              {canceledItens.length === 0 ? (
                <p className="text-slate-400">Nenhum cancelamento no período selecionado.</p>
              ) : (
                canceledItens.map((c) => (
                  <div key={c.id} className="flex flex-wrap justify-between rounded-xl border border-red-200/70 bg-red-50/40 p-3 dark:border-red-900/40 dark:bg-red-950/20">
                    <div>
                      <p className="font-bold text-red-700 dark:text-red-300">
                        {c.quantidade}x {c.produtoNome} — Mesa {c.mesaNumero}
                      </p>
                      <p className="text-slate-600 dark:text-slate-400">
                        Motivo: {c.motivoCancelamento} · Autorizado por: <strong>{c.canceladoPorNome}</strong>
                      </p>
                    </div>
                    <span className="font-mono font-bold text-red-600">{formatBRL(c.totalItem)}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Tab: Financeiro */}
      {tab === 'financeiro' && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="cp-card p-4">
            <p className="text-xs text-slate-500">Faturamento Bruto (Pedidos)</p>
            <p className="mt-1 font-mono text-xl font-extrabold">{formatBRL(faturamentoBruto)}</p>
          </div>
          <div className="cp-card p-4">
            <p className="text-xs text-slate-500">Recebido no Caixa</p>
            <p className="mt-1 font-mono text-xl font-extrabold text-emerald-600">{formatBRL(totalRecebido)}</p>
          </div>
          <div className="cp-card p-4">
            <p className="text-xs text-slate-500">Taxas de Serviço</p>
            <p className="mt-1 font-mono text-xl font-extrabold">{formatBRL(taxasServico)}</p>
          </div>
          <div className="cp-card p-4">
            <p className="text-xs text-slate-500">Descontos / Cancelamentos</p>
            <p className="mt-1 font-mono text-xl font-extrabold text-amber-600">
              {formatBRL(descontos)} / {formatBRL(cancelamentosValor)}
            </p>
          </div>
          <div className="cp-card p-4">
            <p className="text-xs text-slate-500">Despesas Operacionais</p>
            <p className="mt-1 font-mono text-xl font-extrabold text-red-600">{formatBRL(totalDespesas)}</p>
          </div>
          <div className="cp-card p-4">
            <p className="text-xs text-slate-500">CMV Teórico (Ficha Técnica)</p>
            <p className="mt-1 font-mono text-xl font-extrabold">{formatBRL(cmvTeorico)}</p>
          </div>
          <div className="cp-card p-4 sm:col-span-2">
            <p className="text-xs text-slate-500">Resultado Operacional Estimado</p>
            <p className={`mt-1 font-mono text-2xl font-extrabold ${resultadoOperacional >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
              {formatBRL(resultadoOperacional)}
            </p>
          </div>
        </div>
      )}

      {/* Tab: Estoque & CMV */}
      {tab === 'estoque' && (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="cp-card p-4">
              <p className="text-xs text-slate-500">CMV Teórico</p>
              <p className="mt-1 font-mono text-xl font-extrabold">{formatBRL(cmvTeorico)}</p>
            </div>
            <div className="cp-card p-4">
              <p className="text-xs text-slate-500">Compras de Estoque no Período</p>
              <p className="mt-1 font-mono text-xl font-extrabold">{formatBRL(comprasPeriodo)}</p>
            </div>
            <div className="cp-card p-4">
              <p className="text-xs text-slate-500">Perdas / Desperdícios Registrados</p>
              <p className="mt-1 font-mono text-xl font-extrabold text-red-600">
                {movimentacoesEstoque.filter((m) => (m.tipo === 'perda' || m.tipo === 'desperdicio') && inRange(m.criadoEm)).length} ocorrências
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
