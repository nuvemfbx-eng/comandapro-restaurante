import React, { useEffect, useRef, useState } from 'react';
import {
  LayoutDashboard,
  Smartphone,
  Grid2X2,
  ChefHat,
  Wine,
  CreditCard,
  Printer,
  BookOpen,
  Package,
  BarChart3,
  Bike,
  QrCode,
  Users,
  UserCog,
  Settings,
  Sun,
  Moon,
  LogOut,
  Wifi,
  WifiOff,
  Menu,
  X,
  Bell,
  BellRing,
  Volume2,
  VolumeX,
  UtensilsCrossed,
  Wallet,
} from 'lucide-react';
import { useRestaurant } from '../context/RestaurantContext';
import { apiRequest } from '../lib/api';
import {
  getBrowserAutoPrintEnabled,
  printReceiptViaBrowserDialog,
  sendEscPosViaWebUSB,
} from '../lib/browserPrint';
import { CARGO_LABELS, PermissaoKey } from '../types/domain';

export type NavTab =
  | 'garcom'
  | 'mesas'
  | 'kds_cozinha'
  | 'kds_bar'
  | 'caixa'
  | 'impressoras'
  | 'dashboard'
  | 'cardapio'
  | 'estoque'
  | 'fluxo_caixa'
  | 'relatorios'
  | 'delivery'
  | 'qrcode'
  | 'clientes'
  | 'usuarios'
  | 'configuracoes';

interface NavItem {
  id: NavTab;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  group: 'operacao' | 'producao' | 'gestao' | 'expansao';
  perm?: PermissaoKey;
  badge?: number;
}

interface AppShellProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  children: React.ReactNode;
}

export function AppShell({ activeTab, onSelectTab, children }: AppShellProps) {
  const {
    staffUser,
    estabelecimento,
    online,
    darkMode,
    toggleDarkMode,
    signOut,
    can,
    notify,
    alertPrefs,
    updateAlertPrefs,
    audioUnlocked,
    enableAndTestAlerts,
    itensPedido,
    impressoras,
    filasImpressao,
    solicitacoesMesa,
    comandas,
  } = useRestaurant();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [browserAutoPrint, setBrowserAutoPrint] = useState<boolean>(() => getBrowserAutoPrintEnabled());
  const browserPrintedJobsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const syncFlag = () => setBrowserAutoPrint(getBrowserAutoPrintEnabled());
    window.addEventListener('comandapro:autoprint-changed', syncFlag);
    window.addEventListener('storage', syncFlag);
    return () => {
      window.removeEventListener('comandapro:autoprint-changed', syncFlag);
      window.removeEventListener('storage', syncFlag);
    };
  }, []);

  useEffect(() => {
    if (!browserAutoPrint) return;
    if (!can('impressoras_gerenciar') && !can('caixa_operar')) return;

    const pending = filasImpressao.filter(
      (j) => (j.status === 'aguardando' || j.status === 'reenvio_solicitado') && j.impressoraId
    );
    if (pending.length === 0) return;

    const printerMap = new Map(impressoras.map((p) => [p.id, p]));
    let cancelled = false;

    (async () => {
      for (const job of pending) {
        if (cancelled) break;
        const jobToken = `${job.id}:${job.tentativas}:${job.status}`;
        if (browserPrintedJobsRef.current.has(jobToken)) continue;
        const printer = job.impressoraId ? printerMap.get(job.impressoraId) : undefined;
        if (!printer || printer.ativa === false) continue;

        const isWebUsb = printer.conexao === 'usb' && String(printer.usbDevice || '').startsWith('webusb:');
        const isBrowserMode = printer.conexao === 'navegador';
        if (!isWebUsb && !isBrowserMode) continue;

        browserPrintedJobsRef.current.add(jobToken);
        try {
          if (isWebUsb) {
            await sendEscPosViaWebUSB(printer, job.escposBase64);
          } else {
            await printReceiptViaBrowserDialog(
              job.textoCupom,
              `${printer.nome} - Pedido ${job.pedidoNumero || job.tipoJob}`,
              printer.larguraMm || 80
            );
          }
          await apiRequest(`/api/filas-impressao/${job.id}/confirmar-navegador`, {
            method: 'POST',
            body: { impressoraUtilizadaNome: printer.nome },
          });
        } catch (err) {
          notify(
            'warning',
            `Impressão pendente (${printer.nome})`,
            err instanceof Error ? err.message : String(err)
          );
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [browserAutoPrint, filasImpressao, impressoras, can, notify]);

  const readyCount = itensPedido.filter((i) => i.statusPreparo === 'pronto').length;
  const cozinhaQueueCount = itensPedido.filter(
    (i) =>
      i.setorId !== 'setor-bar' &&
      (i.statusPreparo === 'novo' || i.statusPreparo === 'preparando' || i.statusPreparo === 'finalizando')
  ).length;
  const barQueueCount = itensPedido.filter(
    (i) =>
      i.setorId === 'setor-bar' &&
      (i.statusPreparo === 'novo' || i.statusPreparo === 'preparando' || i.statusPreparo === 'finalizando')
  ).length;
  const printPendingCount = filasImpressao.filter(
    (j) => j.status === 'aguardando' || j.status === 'falha' || j.status === 'reenvio_solicitado'
  ).length;
  const pendingWaiterClosuresCount = comandas.filter(
    (c) =>
      c.status !== 'fechada' &&
      c.status !== 'cancelada' &&
      c.fechamentoGarcom?.statusConferencia === 'pendente'
  ).length;
  const pendingCallItems = solicitacoesMesa.filter((s) => s.status === 'pendente');
  const callsPending = pendingCallItems.length;
  const showCallAlerts = can('garcom_lancar_pedido') || can('mesas_ver_todas') || can('caixa_operar');

  const handleQuickAttendCall = async (id: string) => {
    try {
      await apiRequest(`/api/solicitacoes/${id}/atender`, { method: 'PATCH' });
      notify('success', 'Chamado atendido!');
    } catch (err) {
      notify('error', 'Erro ao atender chamado', err instanceof Error ? err.message : String(err));
    }
  };

  const allNavItems: NavItem[] = [
    { id: 'garcom', label: 'App do Garçom', shortLabel: 'Garçom', icon: Smartphone, group: 'operacao', perm: 'garcom_lancar_pedido', badge: readyCount + callsPending },
    { id: 'mesas', label: 'Mapa de Mesas', shortLabel: 'Mesas', icon: Grid2X2, group: 'operacao', perm: 'mesas_ver_todas' },
    { id: 'caixa', label: 'Caixa / PDV', shortLabel: 'Caixa', icon: CreditCard, group: 'operacao', perm: 'caixa_operar', badge: pendingWaiterClosuresCount },
    { id: 'delivery', label: 'Delivery & Retirada', shortLabel: 'Delivery', icon: Bike, group: 'operacao', perm: 'delivery_gerenciar' },

    { id: 'kds_cozinha', label: 'KDS Cozinha', shortLabel: 'Cozinha', icon: ChefHat, group: 'producao', perm: 'kds_cozinha', badge: cozinhaQueueCount },
    { id: 'kds_bar', label: 'KDS Bar', shortLabel: 'Bar', icon: Wine, group: 'producao', perm: 'kds_bar', badge: barQueueCount },
    { id: 'impressoras', label: 'Impressoras & Fila', shortLabel: 'Impress.', icon: Printer, group: 'producao', perm: 'impressoras_gerenciar', badge: printPendingCount },

    { id: 'dashboard', label: 'Painel Principal', shortLabel: 'Painel', icon: LayoutDashboard, group: 'gestao', perm: 'dashboard_ver' },
    { id: 'cardapio', label: 'Cardápio & Produtos', shortLabel: 'Cardápio', icon: BookOpen, group: 'gestao', perm: 'cardapio_gerenciar' },
    { id: 'qrcode', label: 'Cardápio Digital', shortLabel: 'Digital', icon: QrCode, group: 'gestao', perm: 'cardapio_gerenciar' },
    { id: 'estoque', label: 'Insumos & Estoque', shortLabel: 'Insumos', icon: Package, group: 'gestao', perm: 'estoque_gerenciar' },
    { id: 'fluxo_caixa', label: 'Fluxo de Caixa', shortLabel: 'Fluxo', icon: Wallet, group: 'gestao', perm: 'relatorios_ver' },
    { id: 'relatorios', label: 'Relatórios & Financeiro', shortLabel: 'Relat.', icon: BarChart3, group: 'gestao', perm: 'relatorios_ver' },

    { id: 'clientes', label: 'Clientes & Fidelidade', shortLabel: 'Clientes', icon: Users, group: 'expansao', perm: 'clientes_gerenciar' },
    { id: 'usuarios', label: 'Equipe & Auditoria', shortLabel: 'Equipe', icon: UserCog, group: 'expansao', perm: 'usuarios_gerenciar' },
    { id: 'configuracoes', label: 'Configurações', shortLabel: 'Config.', icon: Settings, group: 'expansao', perm: 'configuracoes_gerenciar' },
  ];

  const allowedNav = allNavItems.filter((item) => {
    if (item.id === 'kds_cozinha' && estabelecimento?.kdsCozinhaAtivo === false) return false;
    if (item.id === 'kds_bar' && estabelecimento?.kdsBarAtivo === false) return false;
    return !item.perm || can(item.perm);
  });
  const groups: Array<{ id: NavItem['group']; label: string }> = [
    { id: 'operacao', label: 'Operação' },
    { id: 'producao', label: 'Produção & Impressão' },
    { id: 'gestao', label: 'Gestão' },
    { id: 'expansao', label: 'Relacionamento & Admin' },
  ];

  const mobileBottomItems = allowedNav.slice(0, 4);

  const handleSelect = (id: NavTab) => {
    onSelectTab(id);
    setMobileMenuOpen(false);
  };

  return (
    <div className="flex min-h-screen bg-[#FAF9F7] text-slate-900 dark:bg-[#111315] dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden w-64 shrink-0 flex-col border-r border-stone-200/90 bg-white lg:flex dark:border-slate-800 dark:bg-[#16191D]">
        <div className="flex h-16 items-center gap-3 border-b border-stone-200/80 px-5 dark:border-slate-800">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600 text-white shadow-sm">
            <UtensilsCrossed className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-extrabold text-slate-900 dark:text-white">
              {estabelecimento?.nome || 'ComandaPro'}
            </p>
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Gestão de Restaurante
            </p>
          </div>
        </div>

        <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
          {groups.map((grp) => {
            const items = allowedNav.filter((i) => i.group === grp.id);
            if (items.length === 0) return null;
            return (
              <div key={grp.id}>
                <p className="mb-1.5 px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  {grp.label}
                </p>
                <div className="space-y-0.5">
                  {items.map((item) => {
                    const Icon = item.icon;
                    const active = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        onClick={() => handleSelect(item.id)}
                        className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
                          active
                            ? 'bg-brand-50 text-brand-700 dark:bg-brand-900/30 dark:text-brand-300'
                            : 'text-slate-600 hover:bg-stone-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/70'
                        }`}
                      >
                        <span className="flex items-center gap-2.5">
                          <Icon className={`h-4 w-4 ${active ? 'text-brand-600 dark:text-brand-400' : 'text-slate-400'}`} />
                          {item.label}
                        </span>
                        {item.badge !== undefined && item.badge > 0 && (
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                              active
                                ? 'bg-brand-600 text-white'
                                : 'bg-stone-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200'
                            }`}
                          >
                            {item.badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>

        {/* User Footer */}
        <div className="border-t border-stone-200/80 p-3 dark:border-slate-800">
          <div className="flex items-center gap-2.5 rounded-xl bg-stone-50 p-2.5 dark:bg-slate-800/50">
            {staffUser?.fotoUrl ? (
              <img
                src={staffUser.fotoUrl}
                alt={staffUser.nome}
                className="h-9 w-9 rounded-full object-cover"
                referrerPolicy="no-referrer"
              />
            ) : (
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-100 text-sm font-bold text-brand-700 dark:bg-brand-900/40 dark:text-brand-300">
                {(staffUser?.nome || 'U').charAt(0).toUpperCase()}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-bold text-slate-900 dark:text-white">
                {staffUser?.nome}
              </p>
              <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                {staffUser ? CARGO_LABELS[staffUser.cargo] : ''}
              </p>
            </div>
            <button
              onClick={signOut}
              title="Sair"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-stone-200 hover:text-red-600 dark:hover:bg-slate-700"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="no-print sticky top-0 z-30 flex h-14 items-center justify-between border-b border-stone-200/80 bg-white/95 px-4 backdrop-blur dark:border-slate-800 dark:bg-[#16191D]/95 lg:px-6">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-xl p-2 text-slate-600 hover:bg-stone-100 lg:hidden dark:text-slate-300 dark:hover:bg-slate-800"
              aria-label="Abrir menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="lg:hidden">
              <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                {estabelecimento?.nome || 'ComandaPro'}
              </p>
            </div>
            <h1 className="hidden text-base font-bold text-slate-900 lg:block dark:text-white">
              {allNavItems.find((n) => n.id === activeTab)?.label || 'ComandaPro'}
            </h1>
          </div>

          <div className="flex items-center gap-2">
            {callsPending > 0 && showCallAlerts && (
              <button
                onClick={() => handleSelect('garcom')}
                className="flex animate-pulse items-center gap-1.5 rounded-full bg-rose-600 px-3 py-1 text-xs font-extrabold text-white shadow-sm"
              >
                <BellRing className="h-3.5 w-3.5" />
                {callsPending} {callsPending === 1 ? 'chamado' : 'chamados'}
              </button>
            )}

            {readyCount > 0 && can('garcom_lancar_pedido') && (
              <button
                onClick={() => handleSelect('garcom')}
                className="flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800 transition hover:bg-emerald-200 dark:bg-emerald-900/40 dark:text-emerald-300"
              >
                <Bell className="h-3.5 w-3.5" />
                {readyCount} {readyCount === 1 ? 'pronto' : 'prontos'}
              </button>
            )}

            {showCallAlerts && (
              <button
                onClick={() => {
                  if (!audioUnlocked) {
                    enableAndTestAlerts();
                  } else {
                    updateAlertPrefs({ somAtivo: !alertPrefs.somAtivo });
                  }
                }}
                className={`rounded-xl p-2 transition ${
                  alertPrefs.somAtivo
                    ? 'text-brand-600 hover:bg-brand-50 dark:text-brand-400 dark:hover:bg-slate-800'
                    : 'text-slate-400 hover:bg-stone-100 dark:hover:bg-slate-800'
                }`}
                title={
                  !audioUnlocked
                    ? 'Toque para ativar e testar som/vibração no celular'
                    : alertPrefs.somAtivo
                    ? 'Som de chamados ativo (clique para silenciar)'
                    : 'Som de chamados silenciado (clique para ativar)'
                }
              >
                {alertPrefs.somAtivo ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
              </button>
            )}

            <span
              className={`hidden items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold sm:inline-flex ${
                online
                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300'
                  : 'bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-300'
              }`}
            >
              {online ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
              {online ? 'Tempo Real' : 'Offline'}
            </span>

            <button
              onClick={toggleDarkMode}
              className="rounded-xl p-2 text-slate-600 hover:bg-stone-100 dark:text-slate-300 dark:hover:bg-slate-800"
              aria-label="Alternar tema claro e escuro"
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </header>

        {/* Global Incoming Customer Call Banner (visible even when waiter is inside another table's menu) */}
        {showCallAlerts && pendingCallItems.length > 0 && (
          <div className="no-print border-b border-rose-300 bg-rose-600 px-4 py-2.5 text-white shadow-md lg:px-6">
            <div className="mx-auto flex max-w-5xl flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2.5">
                <BellRing className="h-5 w-5 shrink-0 animate-bounce" />
                <div className="text-xs sm:text-sm">
                  <span className="font-extrabold">
                    Mesa {pendingCallItems[0].mesaNumero}{' '}
                    {pendingCallItems[0].tipo === 'pedir_conta'
                      ? 'solicitou a conta!'
                      : pendingCallItems[0].tipo === 'pedido_qr'
                      ? 'enviou pedido pelo QR Code!'
                      : 'está chamando o garçom!'}
                  </span>
                  {pendingCallItems[0].mensagem && (
                    <span className="ml-1.5 opacity-90">— {pendingCallItems[0].mensagem}</span>
                  )}
                  {pendingCallItems.length > 1 && (
                    <span className="ml-2 rounded-full bg-white/20 px-2 py-0.5 text-[11px] font-bold">
                      +{pendingCallItems.length - 1} na fila
                    </span>
                  )}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  onClick={() => handleQuickAttendCall(pendingCallItems[0].id)}
                  className="rounded-xl bg-white px-3.5 py-1.5 text-xs font-extrabold text-rose-700 shadow-xs hover:bg-rose-50"
                >
                  Atender Mesa {pendingCallItems[0].mesaNumero}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Page Body */}
        <main className="flex-1 overflow-x-hidden p-4 pb-24 lg:p-6 lg:pb-8">
          {children}
        </main>

        {/* Mobile Bottom Navigation */}
        <nav className="no-print fixed bottom-0 left-0 right-0 z-40 flex items-center justify-around border-t border-stone-200 bg-white/95 px-2 py-1.5 backdrop-blur lg:hidden dark:border-slate-800 dark:bg-[#16191D]/95">
          {mobileBottomItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => handleSelect(item.id)}
                className={`relative flex flex-col items-center gap-0.5 rounded-xl px-3 py-1.5 text-[11px] font-semibold transition ${
                  active ? 'text-brand-600 dark:text-brand-400' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span>{item.shortLabel}</span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span className="absolute right-1 top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-brand-600 px-1 text-[10px] font-bold text-white">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
          <button
            onClick={() => setMobileMenuOpen(true)}
            className="flex flex-col items-center gap-0.5 rounded-xl px-3 py-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400"
          >
            <Menu className="h-5 w-5" />
            <span>Mais</span>
          </button>
        </nav>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 flex w-72 max-w-[85vw] flex-col bg-white shadow-2xl dark:bg-[#16191D]">
            <div className="flex h-14 items-center justify-between border-b border-stone-200 px-4 dark:border-slate-800">
              <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                {estabelecimento?.nome || 'ComandaPro'}
              </span>
              <button
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-stone-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 space-y-4 overflow-y-auto p-3">
              {groups.map((grp) => {
                const items = allowedNav.filter((i) => i.group === grp.id);
                if (items.length === 0) return null;
                return (
                  <div key={grp.id}>
                    <p className="mb-1 px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      {grp.label}
                    </p>
                    {items.map((item) => {
                      const Icon = item.icon;
                      const active = activeTab === item.id;
                      return (
                        <button
                          key={item.id}
                          onClick={() => handleSelect(item.id)}
                          className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm font-semibold ${
                            active
                              ? 'bg-brand-50 text-brand-700 dark:bg-brand-900/30 dark:text-brand-300'
                              : 'text-slate-700 hover:bg-stone-100 dark:text-slate-300 dark:hover:bg-slate-800'
                          }`}
                        >
                          <span className="flex items-center gap-2.5">
                            <Icon className="h-4 w-4" />
                            {item.label}
                          </span>
                          {item.badge !== undefined && item.badge > 0 && (
                            <span className="rounded-full bg-brand-600 px-2 py-0.5 text-[11px] font-bold text-white">
                              {item.badge}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
            <div className="border-t border-stone-200 p-3 dark:border-slate-800">
              <button
                onClick={signOut}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-red-200 py-2.5 text-sm font-semibold text-red-600 hover:bg-red-50 dark:border-red-900/40 dark:hover:bg-red-950/30"
              >
                <LogOut className="h-4 w-4" />
                Sair ({staffUser?.nome})
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
