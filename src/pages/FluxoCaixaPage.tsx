import React, { useCallback, useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  ArrowDownCircle,
  ArrowUpCircle,
  Calendar,
  CheckCircle2,
  Clock,
  DollarSign,
  Edit3,
  FileSpreadsheet,
  Filter,
  Landmark,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useRestaurant } from '../context/RestaurantContext';
import { apiRequest } from '../lib/api';
import {
  FORMA_PAGAMENTO_LABELS,
  FormaPagamento,
  formatBRL,
  formatDateBR,
  LancamentoFluxoCaixa,
} from '../types/domain';

type OrigemFluxo = 'PDV' | 'Caixa' | 'Despesa' | 'Compra' | 'Manual';

interface UnifiedCashEntry {
  id: string;
  sourceId: string;
  origem: OrigemFluxo;
  tipo: 'entrada' | 'saida';
  dataMovimento: string; // YYYY-MM-DD
  sortTs: string;
  descricao: string;
  detalhe: string;
  categoria: string;
  formaPagamento: string;
  conta: 'Caixa Físico' | 'Conta Bancária' | 'Carteira Digital / Apps';
  status: 'realizado' | 'previsto';
  valor: number;
  manualDoc?: LancamentoFluxoCaixa;
}

const CATEGORIAS_ENTRADA = [
  'Vendas Salão / Balcão',
  'Repasse Apps (iFood / Rappi)',
  'Eventos / Catering',
  'Aporte / Capital',
  'Reembolso / Estorno',
  'Outras Entradas',
];

const CATEGORIAS_SAIDA = [
  'Fornecedores / Insumos',
  'Folha & Encargos',
  'Pró-labore / Sócios',
  'Aluguel & Condomínio',
  'Energia, Água & Gás',
  'Impostos & Taxas',
  'Taxas de Maquininha / Apps',
  'Manutenção & Limpeza',
  'Marketing & Divulgação',
  'Outras Saídas',
];

const FORMAS_EXTRA: Record<string, string> = {
  ...FORMA_PAGAMENTO_LABELS,
  transferencia: 'Transferência / TED',
  boleto: 'Boleto Bancário',
  outro: 'Outro',
};

function todayIsoDate(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
}

function addDaysIso(isoDate: string, delta: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return dt.toISOString().slice(0, 10);
}

function toDayBR(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}`;
}

export function FluxoCaixaPage() {
  const {
    pagamentos,
    movimentacoesCaixa,
    despesas,
    compras,
    comandas,
    can,
    notify,
  } = useRestaurant();

  const canEdit = can('relatorios_ver');

  const [manuais, setManuais] = useState<LancamentoFluxoCaixa[]>([]);
  const [loadingManuais, setLoadingManuais] = useState(true);

  const today = todayIsoDate();
  const [dateFrom, setDateFrom] = useState(() => `${today.slice(0, 7)}-01`);
  const [dateTo, setDateTo] = useState(() => today);

  const [filterTipo, setFilterTipo] = useState<'todos' | 'entrada' | 'saida'>('todos');
  const [filterStatus, setFilterStatus] = useState<'todos' | 'realizado' | 'previsto'>('todos');
  const [filterOrigem, setFilterOrigem] = useState<'todas' | OrigemFluxo>('todas');
  const [filterConta, setFilterConta] = useState<string>('todas');
  const [searchTerm, setSearchTerm] = useState('');

  // Modal de lançamento manual
  const [modalOpen, setModalOpen] = useState(false);
  const [editingDoc, setEditingDoc] = useState<LancamentoFluxoCaixa | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<{
    tipo: 'entrada' | 'saida';
    descricao: string;
    categoria: string;
    valor: string;
    dataMovimento: string;
    formaPagamento: string;
    conta: 'Caixa Físico' | 'Conta Bancária' | 'Carteira Digital / Apps';
    status: 'realizado' | 'previsto';
    observacoes: string;
  }>({
    tipo: 'saida',
    descricao: '',
    categoria: CATEGORIAS_SAIDA[0],
    valor: '',
    dataMovimento: today,
    formaPagamento: 'pix',
    conta: 'Conta Bancária',
    status: 'realizado',
    observacoes: '',
  });

  const loadManuais = useCallback(async () => {
    setLoadingManuais(true);
    try {
      const res = await apiRequest<{ lancamentos: LancamentoFluxoCaixa[] }>('/api/fluxo-caixa');
      setManuais(res.lancamentos || []);
    } catch (err) {
      notify('error', 'Erro ao carregar lançamentos do fluxo de caixa', err instanceof Error ? err.message : String(err));
    } finally {
      setLoadingManuais(false);
    }
  }, [notify]);

  useEffect(() => {
    loadManuais();
  }, [loadManuais]);

  const comandaById = useMemo(() => {
    const map = new Map<string, { numero: number; mesaNumero: string; clienteNome?: string | null }>();
    for (const c of comandas) {
      map.set(c.id, { numero: c.numero, mesaNumero: c.mesaNumero, clienteNome: c.clienteNome });
    }
    return map;
  }, [comandas]);

  // Consolida TODAS as entradas e saídas (Automáticas do restaurante + Lançamentos Manuais)
  const allEntries = useMemo<UnifiedCashEntry[]>(() => {
    const list: UnifiedCashEntry[] = [];

    // 1. Entradas do PDV / Caixa (pagamentos)
    for (const p of pagamentos) {
      const day = (p.criadoEm || '').slice(0, 10);
      if (!day) continue;
      const com = comandaById.get(p.comandaId);
      const isDinheiro = p.formaPagamento === 'dinheiro';
      list.push({
        id: `pdv-${p.id}`,
        sourceId: p.id,
        origem: 'PDV',
        tipo: 'entrada',
        dataMovimento: day,
        sortTs: p.criadoEm || `${day}T12:00:00Z`,
        descricao: com
          ? `Recebimento Comanda #${String(com.numero).padStart(3, '0')} (${com.mesaNumero})`
          : 'Recebimento PDV',
        detalhe: [com?.clienteNome, p.pagadorLabel, `Op.: ${p.usuarioNome}`].filter(Boolean).join(' · '),
        categoria: 'Vendas PDV',
        formaPagamento: p.formaPagamento,
        conta: isDinheiro ? 'Caixa Físico' : 'Conta Bancária',
        status: 'realizado',
        valor: Number(p.valor || 0),
      });
    }

    // 2. Movimentações de Caixa (suprimento/reforço = entrada; sangria/retirada = saída)
    for (const m of movimentacoesCaixa) {
      if (m.tipo === 'abertura' || m.tipo === 'fechamento') continue;
      const day = (m.criadoEm || '').slice(0, 10);
      if (!day) continue;
      const isEntrada = m.tipo === 'suprimento' || m.tipo === 'reforco';
      list.push({
        id: `cx-${m.id}`,
        sourceId: m.id,
        origem: 'Caixa',
        tipo: isEntrada ? 'entrada' : 'saida',
        dataMovimento: day,
        sortTs: m.criadoEm || `${day}T12:00:00Z`,
        descricao: isEntrada
          ? `Suprimento de Caixa${m.motivo ? `: ${m.motivo}` : ''}`
          : `Sangria / Retirada${m.motivo ? `: ${m.motivo}` : ''}`,
        detalhe: `Operador: ${m.usuarioNome || '—'}`,
        categoria: isEntrada ? 'Suprimento / Reforço' : 'Sangria / Retirada',
        formaPagamento: 'dinheiro',
        conta: 'Caixa Físico',
        status: 'realizado',
        valor: Number(m.valor || 0),
      });
    }

    // 3. Despesas Operacionais (pagas = realizado; em aberto = previsto)
    for (const d of despesas) {
      const day = (d.dataVencimento || d.criadoEm || '').slice(0, 10);
      if (!day) continue;
      list.push({
        id: `desp-${d.id}`,
        sourceId: d.id,
        origem: 'Despesa',
        tipo: 'saida',
        dataMovimento: day,
        sortTs: d.criadoEm || `${day}T12:00:00Z`,
        descricao: d.descricao,
        detalhe: d.pago ? 'Despesa quitada' : `Vencimento ${formatDateBR(`${day}T12:00:00`)}`,
        categoria: d.categoria || 'Despesa Operacional',
        formaPagamento: 'outro',
        conta: 'Conta Bancária',
        status: d.pago ? 'realizado' : 'previsto',
        valor: Number(d.valor || 0),
      });
    }

    // 4. Compras de Estoque / Notas Fiscais
    for (const c of compras) {
      const day = (c.criadoEm || '').slice(0, 10);
      if (!day) continue;
      list.push({
        id: `comp-${c.id}`,
        sourceId: c.id,
        origem: 'Compra',
        tipo: 'saida',
        dataMovimento: day,
        sortTs: c.criadoEm || `${day}T12:00:00Z`,
        descricao: `Compra Estoque · ${c.fornecedorNome || 'Fornecedor'}${c.notaFiscal ? ` (NF ${c.notaFiscal})` : ''}`,
        detalhe: `${c.itens?.length || 0} item(ns) de estoque`,
        categoria: 'Fornecedores / Insumos',
        formaPagamento: 'transferencia',
        conta: 'Conta Bancária',
        status: 'realizado',
        valor: Number(c.total || 0),
      });
    }

    // 5. Lançamentos Manuais do Fluxo de Caixa
    for (const l of manuais) {
      const day = (l.dataMovimento || l.criadoEm || '').slice(0, 10);
      if (!day) continue;
      list.push({
        id: `man-${l.id}`,
        sourceId: l.id,
        origem: 'Manual',
        tipo: l.tipo,
        dataMovimento: day,
        sortTs: l.criadoEm || `${day}T12:00:00Z`,
        descricao: l.descricao,
        detalhe: [l.observacoes, l.usuarioNome ? `Por ${l.usuarioNome}` : ''].filter(Boolean).join(' · '),
        categoria: l.categoria,
        formaPagamento: l.formaPagamento,
        conta: l.conta || 'Conta Bancária',
        status: l.status || 'realizado',
        valor: Number(l.valor || 0),
        manualDoc: l,
      });
    }

    return list.sort((a, b) => {
      if (a.dataMovimento !== b.dataMovimento) return a.dataMovimento.localeCompare(b.dataMovimento);
      return a.sortTs.localeCompare(b.sortTs);
    });
  }, [pagamentos, movimentacoesCaixa, despesas, compras, manuais, comandaById]);

  // Saldo inicial (tudo que foi REALIZADO antes de dateFrom)
  const saldoInicial = useMemo(() => {
    return allEntries.reduce((acc, e) => {
      if (e.status !== 'realizado' || e.dataMovimento >= dateFrom) return acc;
      return e.tipo === 'entrada' ? acc + e.valor : acc - e.valor;
    }, 0);
  }, [allEntries, dateFrom]);

  // Lançamentos no período selecionado
  const entriesInPeriod = useMemo(() => {
    return allEntries.filter((e) => e.dataMovimento >= dateFrom && e.dataMovimento <= dateTo);
  }, [allEntries, dateFrom, dateTo]);

  // Lançamentos filtrados para tabela
  const filteredEntries = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return entriesInPeriod.filter((e) => {
      if (filterTipo !== 'todos' && e.tipo !== filterTipo) return false;
      if (filterStatus !== 'todos' && e.status !== filterStatus) return false;
      if (filterOrigem !== 'todas' && e.origem !== filterOrigem) return false;
      if (filterConta !== 'todas' && e.conta !== filterConta) return false;
      if (q) {
        const hay = `${e.descricao} ${e.categoria} ${e.detalhe} ${e.origem} ${e.conta}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [entriesInPeriod, filterTipo, filterStatus, filterOrigem, filterConta, searchTerm]);

  // KPIs do período
  const metrics = useMemo(() => {
    let entradasRealizadas = 0;
    let entradasPrevistas = 0;
    let saidasRealizadas = 0;
    let saidasPrevistas = 0;

    for (const e of entriesInPeriod) {
      if (e.tipo === 'entrada') {
        if (e.status === 'realizado') entradasRealizadas += e.valor;
        else entradasPrevistas += e.valor;
      } else {
        if (e.status === 'realizado') saidasRealizadas += e.valor;
        else saidasPrevistas += e.valor;
      }
    }

    const resultadoRealizado = entradasRealizadas - saidasRealizadas;
    const saldoFinalRealizado = saldoInicial + resultadoRealizado;
    const saldoProjetado = saldoFinalRealizado + entradasPrevistas - saidasPrevistas;

    return {
      entradasRealizadas,
      entradasPrevistas,
      saidasRealizadas,
      saidasPrevistas,
      resultadoRealizado,
      saldoFinalRealizado,
      saldoProjetado,
    };
  }, [entriesInPeriod, saldoInicial]);

  // Gráfico diário (Entradas vs Saídas + Saldo Acumulado)
  const dailyChartData = useMemo(() => {
    const byDay = new Map<string, { day: string; entradas: number; saidas: number }>();
    for (const e of entriesInPeriod) {
      if (e.status !== 'realizado') continue;
      const cur = byDay.get(e.dataMovimento) || { day: e.dataMovimento, entradas: 0, saidas: 0 };
      if (e.tipo === 'entrada') cur.entradas += e.valor;
      else cur.saidas += e.valor;
      byDay.set(e.dataMovimento, cur);
    }
    const sorted = Array.from(byDay.values()).sort((a, b) => a.day.localeCompare(b.day));
    let running = saldoInicial;
    return sorted.map((d) => {
      running = Number((running + d.entradas - d.saidas).toFixed(2));
      return {
        diaLabel: toDayBR(d.day),
        day: d.day,
        Entradas: Number(d.entradas.toFixed(2)),
        Saidas: Number(d.saidas.toFixed(2)),
        Saldo: running,
      };
    });
  }, [entriesInPeriod, saldoInicial]);

  // Breakdown por Categoria (Entradas e Saídas)
  const categoryBreakdown = useMemo(() => {
    const inMap = new Map<string, number>();
    const outMap = new Map<string, number>();
    for (const e of entriesInPeriod) {
      if (e.tipo === 'entrada') inMap.set(e.categoria, (inMap.get(e.categoria) || 0) + e.valor);
      else outMap.set(e.categoria, (outMap.get(e.categoria) || 0) + e.valor);
    }
    const topIn = Array.from(inMap.entries())
      .map(([categoria, valor]) => ({ categoria, valor }))
      .sort((a, b) => b.valor - a.valor);
    const topOut = Array.from(outMap.entries())
      .map(([categoria, valor]) => ({ categoria, valor }))
      .sort((a, b) => b.valor - a.valor);
    return { topIn, topOut };
  }, [entriesInPeriod]);

  // Saldos por Conta (Realizados no período)
  const accountSummary = useMemo(() => {
    const accounts: Array<'Caixa Físico' | 'Conta Bancária' | 'Carteira Digital / Apps'> = [
      'Caixa Físico',
      'Conta Bancária',
      'Carteira Digital / Apps',
    ];
    return accounts.map((conta) => {
      let ent = 0;
      let sai = 0;
      for (const e of entriesInPeriod) {
        if (e.conta !== conta || e.status !== 'realizado') continue;
        if (e.tipo === 'entrada') ent += e.valor;
        else sai += e.valor;
      }
      return { conta, entradas: ent, saidas: sai, saldo: ent - sai };
    });
  }, [entriesInPeriod]);

  // Saldo corrente na tabela (de cima para baixo em ordem cronológica)
  const entriesWithRunningBalance = useMemo(() => {
    let running = saldoInicial;
    const withBal = filteredEntries.map((e) => {
      if (e.status === 'realizado') {
        running = e.tipo === 'entrada' ? running + e.valor : running - e.valor;
      }
      return { ...e, saldoApos: running };
    });
    return withBal.reverse(); // mais recentes primeiro na tela
  }, [filteredEntries, saldoInicial]);

  const applyDatePreset = (preset: 'hoje' | '7d' | 'mes' | 'mes_passado' | '30d') => {
    const t = todayIsoDate();
    if (preset === 'hoje') {
      setDateFrom(t);
      setDateTo(t);
    } else if (preset === '7d') {
      setDateFrom(addDaysIso(t, -6));
      setDateTo(t);
    } else if (preset === '30d') {
      setDateFrom(addDaysIso(t, -29));
      setDateTo(t);
    } else if (preset === 'mes') {
      setDateFrom(`${t.slice(0, 7)}-01`);
      setDateTo(t);
    } else if (preset === 'mes_passado') {
      const [y, m] = t.split('-').map(Number);
      const firstPrev = new Date(Date.UTC(y, m - 2, 1));
      const lastPrev = new Date(Date.UTC(y, m - 1, 0));
      setDateFrom(firstPrev.toISOString().slice(0, 10));
      setDateTo(lastPrev.toISOString().slice(0, 10));
    }
  };

  const openNewModal = (tipo: 'entrada' | 'saida') => {
    setEditingDoc(null);
    setForm({
      tipo,
      descricao: '',
      categoria: tipo === 'entrada' ? CATEGORIAS_ENTRADA[0] : CATEGORIAS_SAIDA[0],
      valor: '',
      dataMovimento: todayIsoDate(),
      formaPagamento: 'pix',
      conta: 'Conta Bancária',
      status: 'realizado',
      observacoes: '',
    });
    setModalOpen(true);
  };

  const openEditModal = (doc: LancamentoFluxoCaixa) => {
    setEditingDoc(doc);
    setForm({
      tipo: doc.tipo,
      descricao: doc.descricao,
      categoria: doc.categoria,
      valor: String(doc.valor),
      dataMovimento: doc.dataMovimento,
      formaPagamento: doc.formaPagamento || 'pix',
      conta: doc.conta || 'Conta Bancária',
      status: doc.status || 'realizado',
      observacoes: doc.observacoes || '',
    });
    setModalOpen(true);
  };

  const handleSaveManual = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericVal = Number(String(form.valor).replace(',', '.'));
    if (!form.descricao.trim() || !Number.isFinite(numericVal) || numericVal <= 0) {
      notify('error', 'Preencha descrição e valor válido maior que zero.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        ...form,
        valor: numericVal,
      };
      if (editingDoc) {
        const updated = await apiRequest<LancamentoFluxoCaixa>(`/api/fluxo-caixa/${editingDoc.id}`, {
          method: 'PATCH',
          body: payload,
        });
        setManuais((prev) => prev.map((item) => (item.id === editingDoc.id ? updated : item)));
        notify('success', 'Lançamento atualizado no fluxo de caixa!');
      } else {
        const created = await apiRequest<LancamentoFluxoCaixa>('/api/fluxo-caixa', {
          method: 'POST',
          body: payload,
        });
        setManuais((prev) => [created, ...prev]);
        notify(
          'success',
          `${form.tipo === 'entrada' ? 'Entrada' : 'Saída'} registrada com sucesso!`
        );
      }
      setModalOpen(false);
    } catch (err) {
      notify('error', 'Erro ao salvar lançamento', err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (entry: UnifiedCashEntry) => {
    if (entry.origem === 'Manual' && entry.manualDoc) {
      const nextStatus = entry.status === 'realizado' ? 'previsto' : 'realizado';
      try {
        const updated = await apiRequest<LancamentoFluxoCaixa>(`/api/fluxo-caixa/${entry.sourceId}`, {
          method: 'PATCH',
          body: { status: nextStatus },
        });
        setManuais((prev) => prev.map((item) => (item.id === entry.sourceId ? updated : item)));
        notify('success', nextStatus === 'realizado' ? 'Baixa confirmada como Realizado!' : 'Marcado como Previsto.');
      } catch (err) {
        notify('error', 'Erro ao atualizar status', err instanceof Error ? err.message : String(err));
      }
    } else if (entry.origem === 'Despesa') {
      try {
        const nextPago = entry.status !== 'realizado';
        await apiRequest(`/api/despesas/${entry.sourceId}`, {
          method: 'PATCH',
          body: { pago: nextPago },
        });
        notify('success', nextPago ? 'Despesa baixada como paga!' : 'Despesa marcada como pendente.');
      } catch (err) {
        notify('error', 'Erro ao atualizar despesa', err instanceof Error ? err.message : String(err));
      }
    }
  };

  const handleDeleteManual = async (entry: UnifiedCashEntry) => {
    if (entry.origem !== 'Manual') return;
    if (!window.confirm(`Excluir o lançamento "${entry.descricao}" (${formatBRL(entry.valor)})?`)) return;
    try {
      await apiRequest(`/api/fluxo-caixa/${entry.sourceId}`, { method: 'DELETE' });
      setManuais((prev) => prev.filter((item) => item.id !== entry.sourceId));
      notify('success', 'Lançamento excluído do fluxo de caixa.');
    } catch (err) {
      notify('error', 'Erro ao excluir lançamento', err instanceof Error ? err.message : String(err));
    }
  };

  const exportExcel = () => {
    const wb = XLSX.utils.book_new();
    const resumo = [
      { Indicador: 'Período', Valor: `${formatDateBR(`${dateFrom}T12:00:00`)} a ${formatDateBR(`${dateTo}T12:00:00`)}` },
      { Indicador: 'Saldo Inicial', Valor: saldoInicial },
      { Indicador: 'Entradas Realizadas', Valor: metrics.entradasRealizadas },
      { Indicador: 'Saídas Realizadas', Valor: metrics.saidasRealizadas },
      { Indicador: 'Resultado do Período', Valor: metrics.resultadoRealizado },
      { Indicador: 'Saldo Final Realizado', Valor: metrics.saldoFinalRealizado },
      { Indicador: 'Entradas Previstas', Valor: metrics.entradasPrevistas },
      { Indicador: 'Saídas Previstas', Valor: metrics.saidasPrevistas },
      { Indicador: 'Saldo Projetado', Valor: metrics.saldoProjetado },
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(resumo), 'Resumo');

    const diario = dailyChartData.map((d) => ({
      Data: formatDateBR(`${d.day}T12:00:00`),
      Entradas: d.Entradas,
      Saidas: d.Saidas,
      SaldoAcumulado: d.Saldo,
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(diario), 'Fluxo_Diario');

    const extrato = entriesWithRunningBalance.map((e) => ({
      Data: formatDateBR(`${e.dataMovimento}T12:00:00`),
      Tipo: e.tipo === 'entrada' ? 'ENTRADA' : 'SAÍDA',
      Origem: e.origem,
      Status: e.status === 'realizado' ? 'Realizado' : 'Previsto',
      Categoria: e.categoria,
      Descricao: e.descricao,
      Detalhes: e.detalhe,
      Conta: e.conta,
      FormaPagamento: FORMAS_EXTRA[e.formaPagamento] || e.formaPagamento,
      Valor: e.tipo === 'entrada' ? e.valor : -e.valor,
      SaldoApos: e.saldoApos,
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(extrato), 'Extrato_Detalhado');

    XLSX.writeFile(wb, `ComandaPro_FluxoDeCaixa_${dateFrom}_a_${dateTo}.xlsx`);
    notify('success', 'Fluxo de Caixa exportado em Excel (.xlsx)!');
  };

  return (
    <div className="space-y-5">
      {/* Cabeçalho e Ações Rápidas */}
      <div className="cp-card no-print flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-900/30 dark:text-brand-400">
            <Wallet className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              Fluxo de Caixa Completo
            </h2>
            <p className="text-xs text-slate-500">
              Controle unificado de entradas (PDV, suprimentos, aportes) e saídas (sangrias, compras, despesas)
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canEdit && (
            <>
              <button
                type="button"
                onClick={() => openNewModal('entrada')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-extrabold text-white shadow-xs transition hover:bg-emerald-700"
              >
                <ArrowUpCircle className="h-4 w-4" />
                Nova Entrada
              </button>
              <button
                type="button"
                onClick={() => openNewModal('saida')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-extrabold text-white shadow-xs transition hover:bg-rose-700"
              >
                <ArrowDownCircle className="h-4 w-4" />
                Nova Saída
              </button>
            </>
          )}
          <button
            type="button"
            onClick={loadManuais}
            disabled={loadingManuais}
            className="cp-btn-secondary text-xs"
            title="Atualizar lançamentos"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingManuais ? 'animate-spin' : ''}`} />
          </button>
          <button type="button" onClick={exportExcel} className="cp-btn-secondary text-xs">
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
            Excel
          </button>
          <button type="button" onClick={() => window.print()} className="cp-btn-secondary text-xs">
            <Printer className="h-3.5 w-3.5" />
            Imprimir
          </button>
        </div>
      </div>

      {/* Presets de Data & Filtros */}
      <div className="cp-card no-print space-y-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <Calendar className="h-3.5 w-3.5" />
              Período:
            </span>
            {[
              ['hoje', 'Hoje'],
              ['7d', '7 dias'],
              ['mes', 'Este mês'],
              ['mes_passado', 'Mês passado'],
              ['30d', '30 dias'],
            ].map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => applyDatePreset(id as any)}
                className="rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-stone-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="cp-input w-auto text-xs"
            />
            <span className="text-xs text-slate-400">até</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="cp-input w-auto text-xs"
            />
          </div>
        </div>

        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar descrição, categoria, fornecedor..."
              className="cp-input pl-9 text-xs"
            />
          </div>

          <select
            value={filterTipo}
            onChange={(e) => setFilterTipo(e.target.value as any)}
            className="cp-input text-xs"
          >
            <option value="todos">Tipo: Entradas & Saídas</option>
            <option value="entrada">Somente Entradas (+)</option>
            <option value="saida">Somente Saídas (-)</option>
          </select>

          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value as any)}
            className="cp-input text-xs"
          >
            <option value="todos">Status: Todos</option>
            <option value="realizado">Realizado (Pago/Recebido)</option>
            <option value="previsto">Previsto (A Pagar/Receber)</option>
          </select>

          <div className="flex gap-2">
            <select
              value={filterOrigem}
              onChange={(e) => setFilterOrigem(e.target.value as any)}
              className="cp-input text-xs"
            >
              <option value="todas">Origem: Todas</option>
              <option value="PDV">PDV / Vendas</option>
              <option value="Caixa">Caixa (Sangria/Sup.)</option>
              <option value="Despesa">Despesas</option>
              <option value="Compra">Compras Estoque</option>
              <option value="Manual">Lançamento Manual</option>
            </select>
            <select
              value={filterConta}
              onChange={(e) => setFilterConta(e.target.value)}
              className="cp-input text-xs"
            >
              <option value="todas">Todas Contas</option>
              <option value="Caixa Físico">Caixa Físico</option>
              <option value="Conta Bancária">Conta Bancária</option>
              <option value="Carteira Digital / Apps">Apps / Carteira</option>
            </select>
          </div>
        </div>
      </div>

      {/* KPIs Principais */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="cp-card p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Saldo Inicial
          </p>
          <p className={`mt-1 font-mono text-lg font-extrabold ${saldoInicial >= 0 ? 'text-slate-800 dark:text-slate-100' : 'text-rose-600'}`}>
            {formatBRL(saldoInicial)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">
            Acumulado antes de {formatDateBR(`${dateFrom}T12:00:00`)}
          </p>
        </div>

        <div className="cp-card border-emerald-200/70 p-4 dark:border-emerald-900/40">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
              Entradas (Realizadas)
            </p>
            <TrendingUp className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-1 font-mono text-lg font-extrabold text-emerald-600">
            +{formatBRL(metrics.entradasRealizadas)}
          </p>
          {metrics.entradasPrevistas > 0 ? (
            <p className="mt-0.5 text-[11px] font-semibold text-amber-600">
              + {formatBRL(metrics.entradasPrevistas)} previstas
            </p>
          ) : (
            <p className="mt-0.5 text-[11px] text-slate-400">PDV, suprimentos e manuais</p>
          )}
        </div>

        <div className="cp-card border-rose-200/70 p-4 dark:border-rose-900/40">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-400">
              Saídas (Realizadas)
            </p>
            <TrendingDown className="h-4 w-4 text-rose-600" />
          </div>
          <p className="mt-1 font-mono text-lg font-extrabold text-rose-600">
            -{formatBRL(metrics.saidasRealizadas)}
          </p>
          {metrics.saidasPrevistas > 0 ? (
            <p className="mt-0.5 text-[11px] font-semibold text-amber-600">
              + {formatBRL(metrics.saidasPrevistas)} a pagar
            </p>
          ) : (
            <p className="mt-0.5 text-[11px] text-slate-400">Sangrias, compras e despesas</p>
          )}
        </div>

        <div className="cp-card p-4">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Resultado do Período
            </p>
            <DollarSign className="h-4 w-4 text-brand-600" />
          </div>
          <p
            className={`mt-1 font-mono text-lg font-extrabold ${
              metrics.resultadoRealizado >= 0 ? 'text-emerald-600' : 'text-rose-600'
            }`}
          >
            {metrics.resultadoRealizado >= 0 ? '+' : ''}
            {formatBRL(metrics.resultadoRealizado)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">Entradas − Saídas no período</p>
        </div>

        <div className="cp-card bg-slate-900 p-4 text-white dark:bg-slate-800">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
              Saldo Final Acumulado
            </p>
            <Landmark className="h-4 w-4 text-amber-400" />
          </div>
          <p
            className={`mt-1 font-mono text-lg font-extrabold ${
              metrics.saldoFinalRealizado >= 0 ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {formatBRL(metrics.saldoFinalRealizado)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-300">
            Projetado (c/ previstos):{' '}
            <span className="font-mono font-bold text-white">{formatBRL(metrics.saldoProjetado)}</span>
          </p>
        </div>
      </div>

      {/* Gráfico Diário + Resumo por Conta */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="cp-card p-5 lg:col-span-8">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                Evolução Diária (Entradas × Saídas × Saldo)
              </h3>
              <p className="text-xs text-slate-500">
                Movimento financeiro realizado dia a dia no período selecionado
              </p>
            </div>
          </div>

          {dailyChartData.length === 0 ? (
            <div className="flex h-60 items-center justify-center text-xs text-slate-400">
              Nenhuma movimentação realizada no período selecionado.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={dailyChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="diaLabel" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `R$${v}`} width={68} />
                  <Tooltip
                    formatter={(value: number, name: string) => [formatBRL(value), name]}
                    labelFormatter={(label) => `Dia ${label}`}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="Entradas" fill="#10b981" radius={[6, 6, 0, 0]} maxBarSize={32} />
                  <Bar dataKey="Saidas" name="Saídas" fill="#f43f5e" radius={[6, 6, 0, 0]} maxBarSize={32} />
                  <Line
                    type="monotone"
                    dataKey="Saldo"
                    name="Saldo Acumulado"
                    stroke="#f59e0b"
                    strokeWidth={2.5}
                    dot={{ r: 3 }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Saldos por Conta & Categorias */}
        <div className="space-y-4 lg:col-span-4">
          <div className="cp-card p-4">
            <h3 className="mb-3 flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
              <Landmark className="h-4 w-4 text-brand-600" />
              Movimento por Conta (Período)
            </h3>
            <div className="space-y-2.5">
              {accountSummary.map((acc) => (
                <div
                  key={acc.conta}
                  className="rounded-xl border border-stone-200 bg-stone-50/70 p-2.5 dark:border-slate-800 dark:bg-slate-900/50"
                >
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-slate-700 dark:text-slate-200">{acc.conta}</span>
                    <span
                      className={`font-mono font-extrabold ${
                        acc.saldo >= 0 ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    >
                      {formatBRL(acc.saldo)}
                    </span>
                  </div>
                  <div className="mt-1 flex justify-between text-[11px] text-slate-500">
                    <span>Ent: {formatBRL(acc.entradas)}</span>
                    <span>Saí: {formatBRL(acc.saidas)}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="cp-card p-4">
            <h3 className="mb-2.5 flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
              <Filter className="h-4 w-4 text-brand-600" />
              Principais Categorias
            </h3>
            <div className="space-y-2 text-xs">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-600">
                Entradas
              </p>
              {categoryBreakdown.topIn.length === 0 ? (
                <p className="text-[11px] text-slate-400">Sem entradas no período.</p>
              ) : (
                categoryBreakdown.topIn.slice(0, 4).map((c) => (
                  <div key={`in-${c.categoria}`} className="flex items-center justify-between">
                    <span className="truncate text-slate-600 dark:text-slate-300">{c.categoria}</span>
                    <span className="font-mono font-bold text-emerald-600">{formatBRL(c.valor)}</span>
                  </div>
                ))
              )}

              <p className="pt-2 text-[10px] font-extrabold uppercase tracking-wider text-rose-600">
                Saídas
              </p>
              {categoryBreakdown.topOut.length === 0 ? (
                <p className="text-[11px] text-slate-400">Sem saídas no período.</p>
              ) : (
                categoryBreakdown.topOut.slice(0, 5).map((c) => (
                  <div key={`out-${c.categoria}`} className="flex items-center justify-between">
                    <span className="truncate text-slate-600 dark:text-slate-300">{c.categoria}</span>
                    <span className="font-mono font-bold text-rose-600">{formatBRL(c.valor)}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Extrato Detalhado */}
      <div className="cp-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 px-5 py-3.5 dark:border-slate-800">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              Extrato de Entradas e Saídas ({entriesWithRunningBalance.length})
            </h3>
            <p className="text-[11px] text-slate-500">
              Ordenado do mais recente para o mais antigo · O saldo acumulado reflete os itens realizados
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-stone-50 text-[11px] font-bold uppercase text-slate-500 dark:bg-slate-800/50">
              <tr>
                <th className="px-4 py-3">Data</th>
                <th className="px-4 py-3">Descrição / Categoria</th>
                <th className="px-4 py-3">Origem</th>
                <th className="px-4 py-3">Conta / Forma</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Valor</th>
                <th className="px-4 py-3 text-right">Saldo</th>
                <th className="no-print px-4 py-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 dark:divide-slate-800">
              {entriesWithRunningBalance.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-slate-400">
                    Nenhum lançamento encontrado para os filtros atuais.
                  </td>
                </tr>
              ) : (
                entriesWithRunningBalance.map((entry) => (
                  <tr
                    key={entry.id}
                    className="hover:bg-stone-50/70 dark:hover:bg-slate-800/30"
                  >
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-slate-600 dark:text-slate-300">
                      {formatDateBR(`${entry.dataMovimento}T12:00:00`)}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-bold text-slate-900 dark:text-white">{entry.descricao}</p>
                      <p className="text-[11px] text-slate-500">
                        <span className="font-semibold text-slate-600 dark:text-slate-400">
                          {entry.categoria}
                        </span>
                        {entry.detalhe ? ` · ${entry.detalhe}` : ''}
                      </p>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          entry.origem === 'PDV'
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                            : entry.origem === 'Caixa'
                            ? 'bg-sky-50 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300'
                            : entry.origem === 'Compra'
                            ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
                            : entry.origem === 'Despesa'
                            ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
                            : 'bg-violet-50 text-violet-700 dark:bg-violet-950/40 dark:text-violet-300'
                        }`}
                      >
                        {entry.origem}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-700 dark:text-slate-300">{entry.conta}</p>
                      <p className="text-[11px] text-slate-400">
                        {FORMAS_EXTRA[entry.formaPagamento] || entry.formaPagamento}
                      </p>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      {entry.status === 'realizado' ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                          <CheckCircle2 className="h-3 w-3" />
                          Realizado
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
                          <Clock className="h-3 w-3" />
                          Previsto
                        </span>
                      )}
                    </td>
                    <td
                      className={`whitespace-nowrap px-4 py-3 text-right font-mono font-extrabold ${
                        entry.tipo === 'entrada' ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    >
                      {entry.tipo === 'entrada' ? '+' : '-'}
                      {formatBRL(entry.valor)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-mono font-bold text-slate-700 dark:text-slate-300">
                      {formatBRL(entry.saldoApos)}
                    </td>
                    <td className="no-print whitespace-nowrap px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        {canEdit && (entry.origem === 'Manual' || entry.origem === 'Despesa') && (
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(entry)}
                            className="rounded-lg border border-stone-200 px-2 py-1 text-[10px] font-bold text-slate-600 hover:bg-stone-100 dark:border-slate-700 dark:text-slate-300"
                            title={
                              entry.status === 'previsto'
                                ? 'Dar baixa (marcar como realizado)'
                                : 'Voltar para previsto'
                            }
                          >
                            {entry.status === 'previsto' ? 'Dar Baixa' : 'Estornar'}
                          </button>
                        )}
                        {canEdit && entry.origem === 'Manual' && entry.manualDoc && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditModal(entry.manualDoc!)}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-stone-100 hover:text-slate-800 dark:hover:bg-slate-800"
                              title="Editar lançamento"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteManual(entry)}
                              className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                              title="Excluir lançamento"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal de Lançamento Manual (Entrada ou Saída) */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="cp-card w-full max-w-lg overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between border-b border-stone-200 px-5 py-4 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                {form.tipo === 'entrada' ? (
                  <ArrowUpCircle className="h-5 w-5 text-emerald-600" />
                ) : (
                  <ArrowDownCircle className="h-5 w-5 text-rose-600" />
                )}
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                  {editingDoc
                    ? 'Editar Lançamento'
                    : form.tipo === 'entrada'
                    ? 'Nova Entrada no Fluxo de Caixa'
                    : 'Nova Saída no Fluxo de Caixa'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-stone-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveManual} className="space-y-4 p-5">
              {/* Seletor Entrada / Saída */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setForm((prev) => ({
                      ...prev,
                      tipo: 'entrada',
                      categoria: CATEGORIAS_ENTRADA[0],
                    }))
                  }
                  className={`flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-extrabold transition ${
                    form.tipo === 'entrada'
                      ? 'border-emerald-500 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                      : 'border-stone-200 text-slate-500 dark:border-slate-700'
                  }`}
                >
                  <ArrowUpCircle className="h-4 w-4" />
                  Entrada (+)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setForm((prev) => ({
                      ...prev,
                      tipo: 'saida',
                      categoria: CATEGORIAS_SAIDA[0],
                    }))
                  }
                  className={`flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-extrabold transition ${
                    form.tipo === 'saida'
                      ? 'border-rose-500 bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
                      : 'border-stone-200 text-slate-500 dark:border-slate-700'
                  }`}
                >
                  <ArrowDownCircle className="h-4 w-4" />
                  Saída (-)
                </button>
              </div>

              <div>
                <label className="cp-label">Descrição *</label>
                <input
                  type="text"
                  required
                  value={form.descricao}
                  onChange={(e) => setForm((p) => ({ ...p, descricao: e.target.value }))}
                  placeholder={
                    form.tipo === 'entrada'
                      ? 'Ex: Repasse iFood semana 1, Evento fechado...'
                      : 'Ex: Conta de luz, Pagamento fornecedor bebidas...'
                  }
                  className="cp-input"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="cp-label">Categoria</label>
                  <select
                    value={form.categoria}
                    onChange={(e) => setForm((p) => ({ ...p, categoria: e.target.value }))}
                    className="cp-input"
                  >
                    {(form.tipo === 'entrada' ? CATEGORIAS_ENTRADA : CATEGORIAS_SAIDA).map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="cp-label">Valor (R$) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={form.valor}
                    onChange={(e) => setForm((p) => ({ ...p, valor: e.target.value }))}
                    placeholder="0,00"
                    className="cp-input font-mono font-bold"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="cp-label">Data</label>
                  <input
                    type="date"
                    value={form.dataMovimento}
                    onChange={(e) => setForm((p) => ({ ...p, dataMovimento: e.target.value }))}
                    className="cp-input"
                  />
                </div>

                <div>
                  <label className="cp-label">Conta</label>
                  <select
                    value={form.conta}
                    onChange={(e) => setForm((p) => ({ ...p, conta: e.target.value as any }))}
                    className="cp-input"
                  >
                    <option value="Conta Bancária">Conta Bancária</option>
                    <option value="Caixa Físico">Caixa Físico</option>
                    <option value="Carteira Digital / Apps">Carteira Digital / Apps</option>
                  </select>
                </div>

                <div>
                  <label className="cp-label">Status</label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm((p) => ({ ...p, status: e.target.value as any }))}
                    className="cp-input"
                  >
                    <option value="realizado">Realizado (Pago/Receb.)</option>
                    <option value="previsto">Previsto (Agendado)</option>
                  </select>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="cp-label">Forma de Pagamento</label>
                  <select
                    value={form.formaPagamento}
                    onChange={(e) => setForm((p) => ({ ...p, formaPagamento: e.target.value }))}
                    className="cp-input"
                  >
                    {Object.entries(FORMAS_EXTRA).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="cp-label">Observações (opcional)</label>
                  <input
                    type="text"
                    value={form.observacoes}
                    onChange={(e) => setForm((p) => ({ ...p, observacoes: e.target.value }))}
                    placeholder="NF, nº boleto, detalhes..."
                    className="cp-input"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="cp-btn-secondary text-xs"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="cp-btn-primary text-xs"
                >
                  <Plus className="h-4 w-4" />
                  {saving ? 'Salvando...' : editingDoc ? 'Salvar Alterações' : 'Registrar Lançamento'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
