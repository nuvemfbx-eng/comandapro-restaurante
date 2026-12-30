import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  AreaChart,
  Area,
  CartesianGrid,
} from 'recharts';
import {
  TrendingUp,
  ShoppingBag,
  Users,
  Clock,
  AlertTriangle,
  Grid2X2,
  Receipt,
  Ban,
} from 'lucide-react';
import { useRestaurant } from '../context/RestaurantContext';
import {
  FORMA_PAGAMENTO_LABELS,
  FormaPagamento,
  elapsedMinutes,
  formatBRL,
} from '../types/domain';

const PIE_COLORS = ['#DC5332', '#0284C7', '#16A34A', '#D97706', '#475569', '#0D9488'];

export function DashboardPage() {
  const {
    mesas,
    comandas,
    pedidos,
    itensPedido,
    pagamentos,
    categorias,
    setores,
    usuarios,
    estabelecimento,
  } = useRestaurant();

  const [period, setPeriod] = useState<'hoje' | '7d' | '30d' | 'tudo'>('hoje');
  const [staffFilter, setStaffFilter] = useState('todos');
  const [setorFilter, setSetorFilter] = useState('todos');

  const catsMap = useMemo(() => new Map(categorias.map((c) => [c.id, c.nome])), [categorias]);

  const inPeriod = (iso?: string | null) => {
    if (!iso || period === 'tudo') return true;
    const d = new Date(iso).getTime();
    const now = Date.now();
    if (period === 'hoje') {
      const start = new Date();
      start.setHours(0, 0, 0, 0);
      return d >= start.getTime();
    }
    if (period === '7d') return now - d <= 7 * 86400000;
    return now - d <= 30 * 86400000;
  };

  const filteredItens = useMemo(
    () =>
      itensPedido.filter((i) => {
        if (!inPeriod(i.criadoEm)) return false;
        if (staffFilter !== 'todos' && i.garcomId !== staffFilter) return false;
        if (setorFilter !== 'todos' && i.setorId !== setorFilter) return false;
        return true;
      }),
    [itensPedido, period, staffFilter, setorFilter]
  );

  const filteredPags = useMemo(
    () => pagamentos.filter((p) => inPeriod(p.criadoEm)),
    [pagamentos, period]
  );

  const filteredComandas = useMemo(
    () =>
      comandas.filter((c) => {
        if (!inPeriod(c.abertaEm)) return false;
        if (staffFilter !== 'todos' && c.garcomId !== staffFilter) return false;
        return true;
      }),
    [comandas, period, staffFilter]
  );

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const monthStart = new Date(todayStart.getFullYear(), todayStart.getMonth(), 1);

  const faturamentoDia = useMemo(
    () =>
      pagamentos
        .filter((p) => new Date(p.criadoEm).getTime() >= todayStart.getTime())
        .reduce((a, b) => a + b.valor, 0),
    [pagamentos]
  );

  const faturamentoMes = useMemo(
    () =>
      pagamentos
        .filter((p) => new Date(p.criadoEm).getTime() >= monthStart.getTime())
        .reduce((a, b) => a + b.valor, 0),
    [pagamentos]
  );

  const mesasOcupadas = mesas.filter((m) => m.comandaId).length;
  const mesasDisponiveis = mesas.filter((m) => m.status === 'disponivel').length;

  const activeItensPeriod = filteredItens.filter((i) => i.statusPreparo !== 'cancelado');
  const canceledItens = filteredItens.filter((i) => i.statusPreparo === 'cancelado');
  const descontosTotal = filteredComandas.reduce((a, c) => a + Number(c.desconto || 0), 0);
  const totalClientes = filteredComandas.reduce((a, c) => a + Number(c.pessoas || 1), 0);
  const vendasBrutasPeriodo = activeItensPeriod.reduce((a, i) => a + Number(i.totalItem || 0), 0);
  const ticketMedio = filteredComandas.length > 0 ? vendasBrutasPeriodo / filteredComandas.length : 0;

  const emPreparo = itensPedido.filter((i) => i.statusPreparo === 'preparando' || i.statusPreparo === 'finalizando').length;
  const aguardando = itensPedido.filter((i) => i.statusPreparo === 'novo').length;
  const atrasados = itensPedido.filter(
    (i) =>
      (i.statusPreparo === 'novo' || i.statusPreparo === 'preparando' || i.statusPreparo === 'finalizando') &&
      elapsedMinutes(i.criadoEm) >= (i.tempoPreparoMin || estabelecimento?.alertaAtrasoPadraoMin || 15)
  ).length;

  // Chart data: Hourly Traffic
  const hourlyData = useMemo(() => {
    const hours = Array.from({ length: 14 }, (_, i) => i + 10); // 10h - 23h
    return hours.map((h) => {
      const label = `${String(h).padStart(2, '0')}h`;
      const total = activeItensPeriod
        .filter((i) => new Date(i.criadoEm).getHours() === h)
        .reduce((a, b) => a + b.totalItem, 0);
      return { hora: label, total: Math.round(total * 100) / 100 };
    });
  }, [activeItensPeriod]);

  // Chart data: Sales by Category
  const categoryData = useMemo(() => {
    const map = new Map<string, number>();
    for (const i of activeItensPeriod) {
      const name = catsMap.get(i.categoriaId) || 'Outros';
      map.set(name, (map.get(name) || 0) + i.totalItem);
    }
    return Array.from(map.entries())
      .map(([name, value]) => ({ name, value: Math.round(value * 100) / 100 }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 7);
  }, [activeItensPeriod, catsMap]);

  // Chart data: Payment methods
  const paymentData = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of filteredPags) {
      const lbl = FORMA_PAGAMENTO_LABELS[p.formaPagamento as FormaPagamento] || p.formaPagamento;
      map.set(lbl, (map.get(lbl) || 0) + p.valor);
    }
    return Array.from(map.entries()).map(([name, value]) => ({
      name,
      value: Math.round(value * 100) / 100,
    }));
  }, [filteredPags]);

  // Top products
  const topProducts = useMemo(() => {
    const map = new Map<string, { nome: string; qtd: number; total: number }>();
    for (const i of activeItensPeriod) {
      const cur = map.get(i.produtoNome) || { nome: i.produtoNome, qtd: 0, total: 0 };
      cur.qtd += i.quantidade;
      cur.total += i.totalItem;
      map.set(i.produtoNome, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.total - a.total).slice(0, 6);
  }, [activeItensPeriod]);

  // Waiter performance
  const waiterPerf = useMemo(() => {
    const map = new Map<string, { nome: string; itens: number; total: number }>();
    for (const i of activeItensPeriod) {
      const cur = map.get(i.garcomNome) || { nome: i.garcomNome, itens: 0, total: 0 };
      cur.itens += i.quantidade;
      cur.total += i.totalItem;
      map.set(i.garcomNome, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [activeItensPeriod]);

  // Sector sales
  const sectorSales = useMemo(() => {
    const map = new Map<string, number>();
    for (const i of activeItensPeriod) {
      map.set(i.setorNome, (map.get(i.setorNome) || 0) + i.totalItem);
    }
    return Array.from(map.entries()).map(([setor, total]) => ({
      setor,
      total: Math.round(total * 100) / 100,
    }));
  }, [activeItensPeriod]);

  return (
    <div className="space-y-5">
      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1.5">
          {(
            [
              ['hoje', 'Hoje'],
              ['7d', '7 dias'],
              ['30d', '30 dias'],
              ['tudo', 'Todo período'],
            ] as const
          ).map(([k, lbl]) => (
            <button
              key={k}
              onClick={() => setPeriod(k)}
              className={`rounded-xl px-3.5 py-2 text-xs font-bold ${
                period === k
                  ? 'bg-brand-600 text-white'
                  : 'border border-stone-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          <select
            value={staffFilter}
            onChange={(e) => setStaffFilter(e.target.value)}
            className="cp-input w-44 py-1.5 text-xs"
          >
            <option value="todos">Todos funcionários</option>
            {usuarios.map((u) => (
              <option key={u.id} value={u.uid || u.id}>
                {u.nome}
              </option>
            ))}
          </select>
          <select
            value={setorFilter}
            onChange={(e) => setSetorFilter(e.target.value)}
            className="cp-input w-40 py-1.5 text-xs"
          >
            <option value="todos">Todos setores</option>
            {setores.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nome}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="cp-card p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Faturamento do Dia</span>
            <TrendingUp className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 font-mono text-2xl font-extrabold text-emerald-600">
            {formatBRL(faturamentoDia)}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">Mês: {formatBRL(faturamentoMes)}</p>
        </div>

        <div className="cp-card p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Mesas no Salão</span>
            <Grid2X2 className="h-4 w-4 text-brand-600" />
          </div>
          <p className="mt-2 font-mono text-2xl font-extrabold">
            {mesasOcupadas} <span className="text-sm font-semibold text-slate-400">/ {mesas.length}</span>
          </p>
          <p className="mt-1 text-[11px] text-emerald-600">{mesasDisponiveis} disponíveis agora</p>
        </div>

        <div className="cp-card p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Ticket Médio</span>
            <Receipt className="h-4 w-4 text-sky-600" />
          </div>
          <p className="mt-2 font-mono text-2xl font-extrabold">{formatBRL(ticketMedio)}</p>
          <p className="mt-1 text-[11px] text-slate-400">
            {pedidos.filter((p) => inPeriod(p.criadoEm)).length} pedidos · {totalClientes} clientes
          </p>
        </div>

        <div className="cp-card p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Fila de Produção</span>
            <Clock className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 font-mono text-2xl font-extrabold">
            {emPreparo + aguardando}
          </p>
          <p className="mt-1 flex items-center gap-2 text-[11px]">
            <span className="text-blue-600">{emPreparo} preparo</span>
            <span className="text-slate-400">·</span>
            <span className={atrasados > 0 ? 'font-bold text-red-600' : 'text-slate-400'}>
              {atrasados} atrasados
            </span>
          </p>
        </div>
      </div>

      {/* Charts Row 1 */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="cp-card p-5 lg:col-span-7">
          <h3 className="text-sm font-extrabold">Movimento por Horário (R$)</h3>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={hourlyData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                <XAxis dataKey="hora" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip formatter={(v: number) => formatBRL(v)} />
                <Area type="monotone" dataKey="total" stroke="#C23D1E" fill="#F57655" fillOpacity={0.22} strokeWidth={2.5} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="cp-card p-5 lg:col-span-5">
          <h3 className="text-sm font-extrabold">Formas de Pagamento</h3>
          <div className="mt-4 h-64">
            {paymentData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-slate-400">
                Sem pagamentos registrados no período.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={paymentData} dataKey="value" nameKey="name" outerRadius={85} label>
                    {paymentData.map((_, i) => (
                      <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v: number) => formatBRL(v)} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Charts Row 2 */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="cp-card p-5 lg:col-span-6">
          <h3 className="text-sm font-extrabold">Vendas por Categoria (R$)</h3>
          <div className="mt-4 h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categoryData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip formatter={(v: number) => formatBRL(v)} />
                <Bar dataKey="value" fill="#DC5332" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="cp-card p-5 lg:col-span-6">
          <h3 className="text-sm font-extrabold">Vendas por Setor (Bar vs Cozinha)</h3>
          <div className="mt-4 h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={sectorSales} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                <XAxis type="number" tick={{ fontSize: 11 }} />
                <YAxis dataKey="setor" type="category" width={100} tick={{ fontSize: 11 }} />
                <Tooltip formatter={(v: number) => formatBRL(v)} />
                <Bar dataKey="total" fill="#0284C7" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Bottom Analytical Tables */}
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="cp-card p-4">
          <h3 className="flex items-center gap-2 text-sm font-extrabold">
            <ShoppingBag className="h-4 w-4 text-brand-600" />
            Produtos Mais Vendidos
          </h3>
          <div className="mt-3 space-y-2 text-xs">
            {topProducts.length === 0 ? (
              <p className="text-slate-400">Sem vendas no período.</p>
            ) : (
              topProducts.map((p) => (
                <div key={p.nome} className="flex justify-between">
                  <span className="truncate pr-2 font-semibold">
                    {p.qtd}x {p.nome}
                  </span>
                  <span className="font-mono font-bold">{formatBRL(p.total)}</span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="cp-card p-4">
          <h3 className="flex items-center gap-2 text-sm font-extrabold">
            <Users className="h-4 w-4 text-sky-600" />
            Desempenho por Garçom
          </h3>
          <div className="mt-3 space-y-2 text-xs">
            {waiterPerf.length === 0 ? (
              <p className="text-slate-400">Sem lançamentos no período.</p>
            ) : (
              waiterPerf.map((w) => (
                <div key={w.nome} className="flex justify-between">
                  <span className="font-semibold">
                    {w.nome} ({w.itens} itens)
                  </span>
                  <span className="font-mono font-bold text-emerald-600">{formatBRL(w.total)}</span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="cp-card p-4">
          <h3 className="flex items-center gap-2 text-sm font-extrabold">
            <Ban className="h-4 w-4 text-red-600" />
            Cancelamentos & Descontos
          </h3>
          <div className="mt-3 space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-500">Itens cancelados</span>
              <span className="font-mono font-bold text-red-600">
                {canceledItens.length} ({formatBRL(canceledItens.reduce((a, i) => a + i.totalItem, 0))})
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Descontos concedidos</span>
              <span className="font-mono font-bold text-amber-600">{formatBRL(descontosTotal)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Pedidos em atraso agora</span>
              <span className="inline-flex items-center gap-1 font-mono font-bold">
                {atrasados > 0 && <AlertTriangle className="h-3.5 w-3.5 text-red-600" />}
                {atrasados}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
