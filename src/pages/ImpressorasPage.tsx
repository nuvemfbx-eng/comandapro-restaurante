import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Printer,
  Plus,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Clock,
  Eye,
  Copy,
  Terminal,
  Wifi,
  WifiOff,
  Network,
  Usb,
  Search,
  Info,
  X,
  Monitor,
  ChevronDown,
  ChevronUp,
  Trash2,
} from 'lucide-react';
import { useRestaurant } from '../context/RestaurantContext';
import { apiRequest } from '../lib/api';
import {
  getAuthorizedWebUsbDevices,
  getBrowserAutoPrintEnabled,
  isWebUsbSupported,
  pickUsbPrinterWithWebUSB,
  printReceiptViaBrowserDialog,
  sendEscPosViaWebUSB,
  setBrowserAutoPrintEnabled,
  WebUsbSelection,
} from '../lib/browserPrint';
import {
  FilaImpressao,
  Impressora,
  TipoConexaoImpressora,
  formatDateTimeBR,
} from '../types/domain';

interface DiscoveredPrinter {
  ip: string;
  porta: number;
  hostname?: string;
  latenciaMs?: number;
  interfaceRede?: string;
}

interface DiscoveredUsbPrinter {
  name: string;
  devicePath: string;
  driverName?: string;
  portName?: string;
  platform?: string;
  isDefault?: boolean;
  kind?: 'spooler' | 'usb_dev';
}

interface DiscoveryState {
  scanRequested: boolean;
  scanRequestedAt: string | null;
  lastScanAt: string | null;
  agentLastSeenAt: string | null;
  subnetsScanned: string[];
  discoveredPrinters: DiscoveredPrinter[];
  discoveredUsbPrinters: DiscoveredUsbPrinter[];
}

const MODEL_PRESETS = [
  'Epson TM-T20X / TM-T88',
  'Elgin i9 / i8',
  'Bematech MP-4200 TH',
  'Tanca TP-650 / Jetway',
];

export function ImpressorasPage() {
  const { impressoras, filasImpressao, setores, staffUser, can, notify } = useRestaurant();
  const isAdmin = staffUser?.cargo === 'ADMIN';

  const [statusFilter, setStatusFilter] = useState<string>('todos');
  const [setorFilter, setSetorFilter] = useState<string>('todos');
  const [conexaoFilter, setConexaoFilter] = useState<string>('todas');
  const [previewJob, setPreviewJob] = useState<FilaImpressao | null>(null);
  const [printerModal, setPrinterModal] = useState<Partial<Impressora> | null>(null);
  const [busy, setBusy] = useState(false);

  const [agentToken, setAgentToken] = useState<string>('');
  const [showDiscoveryPanel, setShowDiscoveryPanel] = useState(false);
  const [showManualUsbInput, setShowManualUsbInput] = useState(false);
  const [authorizedUsbDevices, setAuthorizedUsbDevices] = useState<WebUsbSelection[]>([]);
  const [browserAutoPrint, setBrowserAutoPrint] = useState<boolean>(() => getBrowserAutoPrintEnabled());
  const [discovery, setDiscovery] = useState<DiscoveryState>({
    scanRequested: false,
    scanRequestedAt: null,
    lastScanAt: null,
    agentLastSeenAt: null,
    subnetsScanned: [],
    discoveredPrinters: [],
    discoveredUsbPrinters: [],
  });

  const refreshAuthorizedUsb = useCallback(async () => {
    const devs = await getAuthorizedWebUsbDevices();
    setAuthorizedUsbDevices(devs);
  }, []);

  const fetchDiscoveryStatus = useCallback(async () => {
    if (!can('impressoras_gerenciar')) return;
    try {
      const data = await apiRequest<DiscoveryState>('/api/impressoras/descobertas');
      setDiscovery({
        ...data,
        discoveredPrinters: Array.isArray(data.discoveredPrinters) ? data.discoveredPrinters : [],
        discoveredUsbPrinters: Array.isArray(data.discoveredUsbPrinters) ? data.discoveredUsbPrinters : [],
      });
    } catch {
      // Silencioso caso ainda não inicializado
    }
  }, [can]);

  useEffect(() => {
    refreshAuthorizedUsb();
    if (!can('impressoras_gerenciar')) return;
    apiRequest<{ printAgentToken: string }>('/api/print-agent/config')
      .then((d) => setAgentToken(d.printAgentToken || ''))
      .catch(() => {});
    fetchDiscoveryStatus();
  }, [can, fetchDiscoveryStatus, refreshAuthorizedUsb]);

  useEffect(() => {
    if (!discovery.scanRequested) return;
    const timer = setInterval(() => {
      fetchDiscoveryStatus();
    }, 2500);
    return () => clearInterval(timer);
  }, [discovery.scanRequested, fetchDiscoveryStatus]);

  const filteredPrinters = useMemo(() => {
    if (conexaoFilter === 'todas') return impressoras;
    return impressoras.filter((p) => (p.conexao || 'rede') === conexaoFilter);
  }, [impressoras, conexaoFilter]);

  const filteredQueue = useMemo(() => {
    return filasImpressao.filter((j) => {
      if (statusFilter !== 'todos' && j.status !== statusFilter) return false;
      if (setorFilter !== 'todos' && j.setorId !== setorFilter) return false;
      return true;
    });
  }, [filasImpressao, statusFilter, setorFilter]);

  const openNewPrinterModal = (tipoConexao: TipoConexaoImpressora, prefillIp = '', prefillPorta = 9100) => {
    setShowManualUsbInput(false);
    setPrinterModal({
      nome: '',
      setorId: setores[0]?.id || 'setor-bar',
      modelo: '',
      larguraMm: 80,
      conexao: tipoConexao,
      ip: prefillIp || (tipoConexao === 'usb' || tipoConexao === 'navegador' ? '' : '192.168.1.110'),
      porta: prefillPorta || 9100,
      wifiSsid: '',
      ipFixo: true,
      timeoutMs: tipoConexao === 'wifi' ? 6000 : 4000,
      usbDevice: '',
      usbLabel: '',
      usbVendorId: undefined,
      usbProductId: undefined,
      usbSerialNumber: '',
      vias: 1,
      ativa: true,
      impressoraReservaId: null,
    });
  };

  const handleToggleAutoPrint = () => {
    const next = !browserAutoPrint;
    setBrowserAutoPrintEnabled(next);
    setBrowserAutoPrint(next);
    window.dispatchEvent(new Event('comandapro:autoprint-changed'));
    notify(
      next ? 'success' : 'info',
      next ? 'Impressão automática ativada neste computador' : 'Impressão automática desativada',
      next
        ? 'Novos pedidos enviados para impressoras "PC / Navegador" ou "USB Direto" serão impressos por esta janela.'
        : 'Você ainda pode imprimir manualmente clicando no botão de impressora na fila.'
    );
  };

  const handlePickWebUsb = async (showAllDevices = false) => {
    try {
      const sel = await pickUsbPrinterWithWebUSB(showAllDevices);
      if (!sel || !printerModal) return;
      await refreshAuthorizedUsb();
      setPrinterModal({
        ...printerModal,
        conexao: 'usb',
        nome: printerModal.nome?.trim() ? printerModal.nome : sel.usbLabel,
        usbDevice: sel.usbDevice,
        usbLabel: sel.usbLabel,
        usbVendorId: sel.usbVendorId,
        usbProductId: sel.usbProductId,
        usbSerialNumber: sel.usbSerialNumber,
      });
      notify('success', 'Impressora USB selecionada!', `${sel.usbLabel} vinculada com sucesso.`);
    } catch (err) {
      notify('error', 'Não foi possível abrir o seletor USB', err instanceof Error ? err.message : String(err));
    }
  };

  const handleSelectDiscoveredUsb = (u: DiscoveredUsbPrinter) => {
    if (!printerModal) return;
    setPrinterModal({
      ...printerModal,
      conexao: 'usb',
      nome: printerModal.nome?.trim() ? printerModal.nome : u.name,
      usbDevice: u.devicePath,
      usbLabel: u.name,
      usbVendorId: undefined,
      usbProductId: undefined,
      usbSerialNumber: '',
    });
    notify('success', 'Impressora selecionada!', `${u.name} preenchida automaticamente.`);
  };

  const handleRequestNetworkScan = async () => {
    if (busy) return;
    setShowDiscoveryPanel(true);
    setBusy(true);
    try {
      await apiRequest('/api/impressoras/descobrir-rede', { method: 'POST' });
      await fetchDiscoveryStatus();
      notify(
        'info',
        'Varredura solicitada',
        'O Agente Local irá listar impressoras Wi-Fi, Rede Local e USB/instaladas no computador.'
      );
    } catch (err) {
      notify('error', 'Falha ao iniciar busca', err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSavePrinter = async () => {
    if (!printerModal?.nome?.trim() || !printerModal?.setorId || busy) {
      notify('error', 'Campos obrigatórios', 'Informe o nome da impressora e o setor de produção.');
      return;
    }
    const tipo = printerModal.conexao || 'rede';
    if ((tipo === 'wifi' || tipo === 'rede') && !printerModal.ip?.trim()) {
      notify('error', 'Endereço IP obrigatório', 'Informe o endereço IP ou hostname da impressora Wi-Fi/Rede.');
      return;
    }
    if (tipo === 'usb' && !printerModal.usbDevice?.trim()) {
      notify(
        'error',
        'Selecione uma impressora USB',
        'Clique em "Selecionar Impressora USB Conectada" ou mude o modo acima para "PC / Navegador (Mais Fácil)".'
      );
      return;
    }

    setBusy(true);
    try {
      if (printerModal.id) {
        await apiRequest(`/api/impressoras/${printerModal.id}`, {
          method: 'PATCH',
          body: printerModal,
        });
        notify('success', 'Impressora atualizada', `${printerModal.nome} salva com sucesso.`);
      } else {
        await apiRequest('/api/impressoras', {
          method: 'POST',
          body: printerModal,
        });
        notify('success', 'Impressora cadastrada', `${printerModal.nome} adicionada ao setor.`);
      }
      setPrinterModal(null);
    } catch (err) {
      notify('error', 'Erro ao salvar impressora', err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleTestPrint = async (imp: Impressora) => {
    setBusy(true);
    try {
      const job = await apiRequest<FilaImpressao>(`/api/impressoras/${imp.id}/teste`, { method: 'POST' });
      if (imp.conexao === 'navegador') {
        await printReceiptViaBrowserDialog(job.textoCupom, `Teste - ${imp.nome}`, imp.larguraMm || 80);
        await apiRequest(`/api/filas-impressao/${job.id}/confirmar-navegador`, {
          method: 'POST',
          body: { impressoraUtilizadaNome: imp.nome },
        });
        notify('success', 'Janela de impressão aberta!', 'Escolha a impressora disponível no computador e confirme.');
      } else if (imp.conexao === 'usb' && String(imp.usbDevice || '').startsWith('webusb:')) {
        await sendEscPosViaWebUSB(imp, job.escposBase64);
        await apiRequest(`/api/filas-impressao/${job.id}/confirmar-navegador`, {
          method: 'POST',
          body: { impressoraUtilizadaNome: imp.nome },
        });
        notify('success', 'Cupom de teste impresso via USB!', `${imp.nome} recebeu os comandos ESC/POS.`);
      } else {
        notify('success', 'Teste enfileirado', `Cupom de teste ESC/POS enviado para ${imp.nome}.`);
      }
    } catch (err) {
      notify('error', 'Erro no teste de impressão', err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleBrowserPrintJob = async (job: FilaImpressao) => {
    setBusy(true);
    try {
      const printer = impressoras.find((p) => p.id === job.impressoraId);
      if (printer?.conexao === 'usb' && String(printer.usbDevice || '').startsWith('webusb:')) {
        await sendEscPosViaWebUSB(printer, job.escposBase64);
      } else {
        await printReceiptViaBrowserDialog(
          job.textoCupom,
          `${job.setorNome} - ${job.pedidoNumero ? `Pedido #${job.pedidoNumero}` : job.tipoJob}`,
          printer?.larguraMm || 80
        );
      }
      await apiRequest(`/api/filas-impressao/${job.id}/confirmar-navegador`, {
        method: 'POST',
        body: { impressoraUtilizadaNome: printer?.nome || job.impressoraNome || 'Navegador' },
      });
      notify('success', 'Impressão enviada pelo navegador!', 'Trabalho marcado como impresso.');
    } catch (err) {
      notify('error', 'Falha ao imprimir pelo navegador', err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleReprint = async (job: FilaImpressao) => {
    setBusy(true);
    try {
      await apiRequest(`/api/filas-impressao/${job.id}/reenviar`, { method: 'POST' });
      notify('info', 'Reimpressão autorizada', `Job ${job.id.slice(0, 6)} recolocado na fila (sem alterar estoque).`);
    } catch (err) {
      notify('error', 'Sem autorização', err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteJob = async (job: FilaImpressao) => {
    if (!isAdmin || busy) return;
    const desc = job.pedidoNumero ? `Pedido #${job.pedidoNumero} (${job.setorNome})` : `${job.tipoJob} (${job.setorNome})`;
    if (!window.confirm(`Excluir esta impressão da fila?\n\n${desc}`)) return;
    setBusy(true);
    try {
      await apiRequest(`/api/filas-impressao/${job.id}`, { method: 'DELETE' });
      if (previewJob?.id === job.id) setPreviewJob(null);
      notify('success', 'Impressão excluída', 'O registro foi removido da fila de impressão.');
    } catch (err) {
      notify('error', 'Erro ao excluir', err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleClearQueue = async () => {
    if (!isAdmin || busy || filteredQueue.length === 0) return;
    const filterLabel = statusFilter === 'todos' ? 'todas as impressões filtradas' : `todas com status "${statusFilter}"`;
    if (
      !window.confirm(
        `Tem certeza que deseja excluir ${filteredQueue.length} item(ns) da fila (${filterLabel})? Esta ação não pode ser desfeita.`
      )
    ) {
      return;
    }
    setBusy(true);
    try {
      const resp = await apiRequest<{ ok: boolean; deleted: number }>('/api/filas-impressao/limpar', {
        method: 'POST',
        body: { status: statusFilter, setorId: setorFilter },
      });
      setPreviewJob(null);
      notify('success', 'Fila limpa', `${resp.deleted} impressão(ões) removida(s) da fila.`);
    } catch (err) {
      notify('error', 'Erro ao limpar fila', err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const agentCommand = `cd print-agent && COMANDAPRO_URL="${window.location.origin}" COMANDAPRO_PRINT_TOKEN="${
    agentToken || 'TOKEN'
  }" node agent.js`;
  const scanCliCommand = `cd print-agent && node agent.js --scan`;

  const renderConexaoBadge = (imp: Impressora) => {
    if (imp.conexao === 'navegador') {
      return (
        <span className="inline-flex items-center gap-1 rounded-md bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300">
          <Monitor className="h-3 w-3" />
          PC / Navegador
        </span>
      );
    }
    if (imp.conexao === 'wifi') {
      return (
        <span className="inline-flex items-center gap-1 rounded-md bg-sky-100 px-2 py-0.5 text-[11px] font-bold text-sky-800 dark:bg-sky-900/40 dark:text-sky-300">
          <Wifi className="h-3 w-3" />
          Wi-Fi {imp.wifiSsid ? `· ${imp.wifiSsid}` : 'Sem Fio'}
        </span>
      );
    }
    if (imp.conexao === 'usb') {
      return (
        <span className="inline-flex items-center gap-1 rounded-md bg-purple-100 px-2 py-0.5 text-[11px] font-bold text-purple-800 dark:bg-purple-900/40 dark:text-purple-300">
          <Usb className="h-3 w-3" />
          {String(imp.usbDevice || '').startsWith('webusb:') ? 'USB Direto (Navegador)' : 'USB Local'}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-md bg-indigo-100 px-2 py-0.5 text-[11px] font-bold text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-300">
        <Network className="h-3 w-3" />
        Rede LAN (Cabo)
      </span>
    );
  };

  const agentRecentlyOnline = useMemo(() => {
    if (!discovery.agentLastSeenAt) return false;
    const diff = Date.now() - new Date(discovery.agentLastSeenAt).getTime();
    return diff < 60000;
  }, [discovery.agentLastSeenAt]);

  return (
    <div className="space-y-6">
      {/* Header & Quick Add Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold">Impressoras Térmicas — Seleção Fácil (PC, USB, Wi-Fi e Rede)</h2>
          <p className="text-xs text-slate-500">
            Roteamento automático por setor (Bar, Cozinha, Japonês, Petiscos, Caixa) via navegador ou Agente Local
          </p>
        </div>
        {can('impressoras_gerenciar') && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleRequestNetworkScan}
              disabled={busy}
              className="cp-btn-secondary text-xs"
              title="Buscar impressoras Wi-Fi, Rede e USB disponíveis"
            >
              <Search className={`h-4 w-4 ${discovery.scanRequested ? 'animate-spin text-brand-600' : ''}`} />
              {discovery.scanRequested ? 'Buscando...' : 'Buscar Disponíveis'}
            </button>
            <button
              onClick={() => openNewPrinterModal('navegador')}
              className="cp-btn-primary text-xs"
              title="Modo mais fácil: imprime direto pelo driver do seu Windows ou Mac"
            >
              <Monitor className="h-4 w-4" />
              + Impressora Fácil (PC)
            </button>
            <button
              onClick={() => openNewPrinterModal('usb')}
              className="cp-btn-secondary border-purple-300 bg-purple-50 text-xs text-purple-800 hover:bg-purple-100 dark:border-purple-800 dark:bg-purple-950/40 dark:text-purple-300"
            >
              <Usb className="h-4 w-4" />
              + USB
            </button>
            <button
              onClick={() => openNewPrinterModal('wifi')}
              className="cp-btn-secondary border-sky-300 bg-sky-50 text-xs text-sky-800 hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-300"
            >
              <Wifi className="h-4 w-4" />
              + Wi-Fi / Rede
            </button>
          </div>
        )}
      </div>

      {/* Browser Printing Station Toggle */}
      <div className="cp-card flex flex-wrap items-center justify-between gap-3 border-emerald-200/80 bg-emerald-50/40 p-3.5 dark:border-emerald-900/40 dark:bg-emerald-950/15">
        <div className="flex items-start gap-2.5">
          <div className="rounded-xl bg-emerald-100 p-2 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
            <Monitor className="h-4 w-4" />
          </div>
          <div>
            <p className="text-xs font-extrabold text-slate-900 dark:text-white">
              Impressão Direta por Este Navegador (sem precisar digitar caminhos USB)
            </p>
            <p className="text-[11px] text-slate-600 dark:text-slate-400">
              Para impressoras no modo <strong>PC / Navegador</strong> ou <strong>USB Direto</strong>, ative abaixo se quiser que este computador imprima novos pedidos automaticamente.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleToggleAutoPrint}
          className={`rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
            browserAutoPrint
              ? 'bg-emerald-600 text-white hover:bg-emerald-700'
              : 'border border-stone-300 bg-white text-slate-700 hover:bg-stone-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
          }`}
        >
          {browserAutoPrint ? 'Auto-impressão ATIVA neste PC' : 'Ativar Auto-impressão neste PC'}
        </button>
      </div>

      {/* Filter pills by connection type */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: 'todas', label: `Todas (${impressoras.length})` },
          { id: 'navegador', label: `PC / Navegador (${impressoras.filter((p) => p.conexao === 'navegador').length})` },
          { id: 'usb', label: `USB (${impressoras.filter((p) => p.conexao === 'usb').length})` },
          { id: 'wifi', label: `Wi-Fi (${impressoras.filter((p) => p.conexao === 'wifi').length})` },
          { id: 'rede', label: `Rede Cabeada (${impressoras.filter((p) => (p.conexao || 'rede') === 'rede').length})` },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setConexaoFilter(tab.id)}
            className={`rounded-full px-3 py-1 text-xs font-bold transition ${
              conexaoFilter === tab.id
                ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                : 'bg-stone-100 text-slate-600 hover:bg-stone-200 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Wi-Fi, LAN & USB Auto-Discovery Panel */}
      {(showDiscoveryPanel ||
        discovery.scanRequested ||
        discovery.discoveredPrinters.length > 0 ||
        discovery.discoveredUsbPrinters.length > 0) &&
        can('impressoras_gerenciar') && (
          <div className="cp-card border-sky-200 bg-sky-50/50 p-4 dark:border-sky-900/50 dark:bg-sky-950/20">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    Impressoras Encontradas (USB do PC, Wi-Fi e Rede Local)
                  </h3>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      agentRecentlyOnline
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                        : 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                    }`}
                  >
                    {agentRecentlyOnline ? 'Agente Local Conectado' : 'Aguardando Agente Local'}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                  {discovery.lastScanAt
                    ? `Última varredura: ${formatDateTimeBR(discovery.lastScanAt)}${
                        discovery.subnetsScanned.length > 0
                          ? ` · Sub-redes: ${discovery.subnetsScanned.join(', ')}`
                          : ''
                      }`
                    : 'Clique em uma impressora encontrada para cadastrá-la com 1 clique, ou use "+ Impressora Fácil (PC)" sem Agente Local.'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleRequestNetworkScan}
                  disabled={busy || discovery.scanRequested}
                  className="cp-btn-secondary py-1 text-xs"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${discovery.scanRequested ? 'animate-spin' : ''}`} />
                  {discovery.scanRequested ? 'Buscando...' : 'Atualizar Busca'}
                </button>
                <button
                  onClick={() => setShowDiscoveryPanel(false)}
                  className="rounded-lg p-1 text-slate-500 hover:bg-stone-200/60 dark:hover:bg-slate-800"
                  title="Ocultar painel de busca"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {(discovery.discoveredPrinters.length > 0 || discovery.discoveredUsbPrinters.length > 0) ? (
              <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {discovery.discoveredUsbPrinters.map((up) => {
                  const existing = impressoras.find((imp) => imp.conexao === 'usb' && imp.usbDevice === up.devicePath);
                  return (
                    <div
                      key={`usb:${up.devicePath}`}
                      className="flex flex-col justify-between rounded-xl border border-purple-200 bg-white p-3 shadow-sm dark:border-purple-900/50 dark:bg-[#181B1F]"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-sm font-extrabold text-slate-900 dark:text-white">
                            {up.name}
                          </span>
                          <span className="shrink-0 rounded bg-purple-100 px-1.5 py-0.5 text-[10px] font-bold text-purple-800 dark:bg-purple-900/40 dark:text-purple-300">
                            USB / PC
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-[11px] text-slate-500">
                          {up.driverName || 'Impressora instalada no computador'}
                          {up.portName ? ` · ${up.portName}` : ''}
                        </p>
                      </div>
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {existing ? (
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Já configurada ({existing.nome})
                          </span>
                        ) : (
                          <button
                            onClick={() => {
                              setShowManualUsbInput(false);
                              setPrinterModal({
                                nome: up.name,
                                setorId: setores[0]?.id || 'setor-bar',
                                modelo: up.driverName || '',
                                larguraMm: 80,
                                conexao: 'usb',
                                ip: '',
                                porta: 9100,
                                wifiSsid: '',
                                ipFixo: true,
                                timeoutMs: 4000,
                                usbDevice: up.devicePath,
                                usbLabel: up.name,
                                vias: 1,
                                ativa: true,
                                impressoraReservaId: null,
                              });
                            }}
                            className="rounded-lg bg-purple-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-purple-700"
                          >
                            Selecionar esta USB
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}

                {discovery.discoveredPrinters.map((dp) => {
                  const existing = impressoras.find(
                    (imp) => imp.ip === dp.ip && Number(imp.porta || 9100) === Number(dp.porta || 9100)
                  );
                  return (
                    <div
                      key={`${dp.ip}:${dp.porta}`}
                      className="flex flex-col justify-between rounded-xl border border-stone-200 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-[#181B1F]"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-sm font-extrabold text-slate-900 dark:text-white">
                            {dp.ip}:{dp.porta}
                          </span>
                          <span className="rounded bg-emerald-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300">
                            {dp.latenciaMs ? `${dp.latenciaMs} ms` : 'Porta 9100 OK'}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          {dp.hostname ? `Host: ${dp.hostname}` : 'Impressora térmica ESC/POS detectada'}
                          {dp.interfaceRede ? ` · Interface: ${dp.interfaceRede}` : ''}
                        </p>
                      </div>
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {existing ? (
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Já configurada ({existing.nome})
                          </span>
                        ) : (
                          <>
                            <button
                              onClick={() => openNewPrinterModal('wifi', dp.ip, dp.porta)}
                              className="rounded-lg bg-sky-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-sky-700"
                            >
                              Usar via Wi-Fi
                            </button>
                            <button
                              onClick={() => openNewPrinterModal('rede', dp.ip, dp.porta)}
                              className="rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-slate-900 dark:bg-slate-700"
                            >
                              Usar via Cabo LAN
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="mt-3 rounded-xl border border-dashed border-sky-300 bg-white/80 p-3 text-xs text-slate-600 dark:border-sky-900 dark:bg-slate-900/50 dark:text-slate-300">
                {discovery.scanRequested ? (
                  <span>
                    Aguardando resposta do Agente Local na rede do restaurante... Certifique-se de que o agente esteja em
                    execução em um computador conectado ao mesmo Wi-Fi / USB das impressoras.
                  </span>
                ) : (
                  <span>
                    Nenhuma impressora encontrada pelo Agente Local ainda. Sem problemas: você pode usar{' '}
                    <strong>+ Impressora Fácil (PC)</strong> ou <strong>+ USB</strong> para selecionar a impressora direto pelo navegador!
                    {' '}Se usar o Agente Local, rode{' '}
                    <code className="rounded bg-stone-200 px-1.5 py-0.5 font-mono dark:bg-slate-800">
                      {scanCliCommand}
                    </code>
                    .
                  </span>
                )}
              </div>
            )}
          </div>
        )}

      {/* Printers Cards Grid */}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {filteredPrinters.map((imp) => {
          const isBrowserManaged =
            imp.conexao === 'navegador' || (imp.conexao === 'usb' && String(imp.usbDevice || '').startsWith('webusb:'));
          const isOnline = imp.online || isBrowserManaged;
          return (
            <div
              key={imp.id}
              className={`cp-card flex flex-col justify-between p-4 ${
                imp.ativa === false ? 'opacity-60' : ''
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div
                      className={`rounded-xl p-2.5 ${
                        imp.conexao === 'navegador'
                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                          : imp.conexao === 'wifi'
                          ? 'bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300'
                          : imp.conexao === 'usb'
                          ? 'bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300'
                          : 'bg-stone-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200'
                      }`}
                    >
                      {imp.conexao === 'navegador' ? (
                        <Monitor className="h-5 w-5" />
                      ) : imp.conexao === 'wifi' ? (
                        <Wifi className="h-5 w-5" />
                      ) : imp.conexao === 'usb' ? (
                        <Usb className="h-5 w-5" />
                      ) : (
                        <Printer className="h-5 w-5" />
                      )}
                    </div>
                    <div>
                      <h3 className="text-sm font-extrabold">{imp.nome}</h3>
                      <div className="mt-1 flex flex-wrap items-center gap-1">
                        <span className="rounded-md bg-brand-50 px-2 py-0.5 text-[11px] font-bold text-brand-700 dark:bg-brand-900/30 dark:text-brand-300">
                          Setor: {imp.setorNome}
                        </span>
                        {imp.ativa === false && (
                          <span className="rounded-md bg-stone-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                            Pausada
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      isOnline
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                        : 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                    }`}
                  >
                    {isOnline ? <CheckCircle2 className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
                    {imp.conexao === 'navegador'
                      ? 'Pronta no PC'
                      : isOnline
                      ? 'Online'
                      : 'Aguard. Agente'}
                  </span>
                </div>

                <div className="mt-3">{renderConexaoBadge(imp)}</div>

                <div className="mt-2.5 space-y-1 text-xs text-slate-600 dark:text-slate-400">
                  {imp.conexao === 'navegador' ? (
                    <p>
                      Impressão:{' '}
                      <strong>{imp.usbLabel || 'Seleção do Windows / Mac (Navegador)'}</strong>
                    </p>
                  ) : imp.conexao === 'usb' ? (
                    <p>
                      Dispositivo:{' '}
                      <strong className="font-mono">{imp.usbLabel || imp.usbDevice || 'USB Local'}</strong>
                    </p>
                  ) : (
                    <p>
                      Endereço:{' '}
                      <strong className="font-mono text-slate-900 dark:text-slate-100">
                        {imp.ip}:{imp.porta || 9100}
                      </strong>{' '}
                      <span className="text-[10px] text-slate-400">
                        ({imp.ipFixo !== false ? 'IP Fixo' : 'DHCP'})
                      </span>
                    </p>
                  )}
                  {imp.modelo && (
                    <p>
                      Modelo: <strong>{imp.modelo}</strong>
                    </p>
                  )}
                  <p>
                    Papel: <strong>{imp.larguraMm} mm</strong> · Vias: <strong>{imp.vias || 1}</strong>
                    {(imp.conexao === 'wifi' || imp.conexao === 'rede') && imp.timeoutMs ? (
                      <span className="text-[11px] text-slate-400"> · Timeout {imp.timeoutMs}ms</span>
                    ) : null}
                  </p>
                  {imp.impressoraReservaId && (
                    <p>
                      Reserva:{' '}
                      <strong>
                        {impressoras.find((p) => p.id === imp.impressoraReservaId)?.nome || imp.impressoraReservaId}
                      </strong>
                    </p>
                  )}
                </div>
              </div>

              <div className="mt-4 flex gap-2 border-t border-stone-200 pt-3 dark:border-slate-800">
                <button
                  onClick={() => handleTestPrint(imp)}
                  disabled={busy}
                  className="cp-btn-secondary flex-1 py-1.5 text-xs"
                >
                  Teste de Impressão
                </button>
                {can('impressoras_gerenciar') && (
                  <button
                    onClick={() => {
                      setShowManualUsbInput(false);
                      setPrinterModal({
                        ...imp,
                        conexao: imp.conexao || 'rede',
                        ipFixo: imp.ipFixo !== false,
                        timeoutMs: imp.timeoutMs || (imp.conexao === 'wifi' ? 6000 : 4000),
                        ativa: imp.ativa !== false,
                      });
                    }}
                    className="cp-btn-secondary px-3 py-1.5 text-xs"
                  >
                    Configurar
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Local Print Agent Setup */}
      {agentToken && (
        <div className="cp-card p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2 text-sm font-extrabold">
                <Terminal className="h-4 w-4 text-brand-600" />
                Ponte Local para Impressoras Wi-Fi, Rede Cabeada (LAN) e USB
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                Execute este agente em qualquer computador ou mini-PC conectado ao mesmo roteador Wi-Fi / rede local do
                restaurante para envio direto ESC/POS sem abrir janelas no navegador.
              </p>
            </div>
            <button
              onClick={() => {
                navigator.clipboard.writeText(agentCommand);
                notify(
                  'success',
                  'Comando copiado!',
                  'Execute no computador conectado ao mesmo Wi-Fi ou rede cabeada das impressoras térmicas.'
                );
              }}
              className="cp-btn-secondary py-1.5 text-xs"
            >
              <Copy className="h-3.5 w-3.5" />
              Copiar comando do agente
            </button>
          </div>
          <pre className="mt-3 overflow-x-auto rounded-xl bg-slate-900 p-3 font-mono text-xs text-emerald-300">
            {agentCommand}
          </pre>
        </div>
      )}

      {/* Auditable Print Queue */}
      <div className="cp-card p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-4 dark:border-slate-800">
          <div>
            <h3 className="text-base font-extrabold">Fila de Impressão Auditável ({filteredQueue.length})</h3>
            <p className="text-xs text-slate-500">
              Um trabalho só muda para <strong>Impresso</strong> após confirmação real do socket TCP/Wi-Fi ou porta USB
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <select
              value={setorFilter}
              onChange={(e) => setSetorFilter(e.target.value)}
              className="cp-input w-40 py-1.5 text-xs"
            >
              <option value="todos">Todos os setores</option>
              {setores.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nome}
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="cp-input w-44 py-1.5 text-xs"
            >
              <option value="todos">Todos os status</option>
              <option value="aguardando">Aguardando impressão</option>
              <option value="enviando">Enviando</option>
              <option value="impresso">Impresso</option>
              <option value="falha">Falha</option>
              <option value="reenvio_solicitado">Reenvio solicitado</option>
            </select>
            {isAdmin && filteredQueue.length > 0 && (
              <button
                type="button"
                onClick={handleClearQueue}
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-100 disabled:opacity-50 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300 dark:hover:bg-red-950/70"
                title="Excluir todas as impressões atualmente filtradas da fila (somente administrador)"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Limpar fila
              </button>
            )}
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-stone-200 text-slate-500 dark:border-slate-800">
                <th className="py-2.5 pr-3">Horário</th>
                <th className="py-2.5 pr-3">Setor / Impressora</th>
                <th className="py-2.5 pr-3">Origem</th>
                <th className="py-2.5 pr-3">Itens no Cupom</th>
                <th className="py-2.5 pr-3">Status</th>
                <th className="py-2.5 pr-3">Tentativas / Erro</th>
                <th className="py-2.5 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 dark:divide-slate-800/80">
              {filteredQueue.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    Nenhum trabalho na fila de impressão com os filtros selecionados.
                  </td>
                </tr>
              ) : (
                filteredQueue.slice(0, 60).map((job) => {
                  const stBadge: Record<string, string> = {
                    aguardando: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
                    enviando: 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300',
                    impresso: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
                    falha: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300',
                    reenvio_solicitado: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-300',
                  };
                  return (
                    <tr key={job.id}>
                      <td className="py-3 pr-3 font-mono text-[11px]">{formatDateTimeBR(job.criadoEm)}</td>
                      <td className="py-3 pr-3">
                        <p className="font-bold">{job.setorNome}</p>
                        <p className="text-[11px] text-slate-500">{job.impressoraNome}</p>
                      </td>
                      <td className="py-3 pr-3">
                        <p className="font-bold">
                          {job.mesaNumero ? `Mesa ${job.mesaNumero}` : job.tipoJob.toUpperCase()}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {job.pedidoNumero ? `Ped #${job.pedidoNumero}` : job.tipoJob} · {job.garcomNome || '-'}
                        </p>
                      </td>
                      <td className="py-3 pr-3">
                        {(job.itens || []).map((i, idx) => (
                          <div key={idx}>
                            {i.quantidade}x {i.produtoNome}
                          </div>
                        ))}
                      </td>
                      <td className="py-3 pr-3">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-bold ${
                            stBadge[job.status] || ''
                          }`}
                        >
                          {job.status === 'impresso' && <CheckCircle2 className="h-3 w-3" />}
                          {job.status === 'falha' && <AlertCircle className="h-3 w-3" />}
                          {job.status === 'aguardando' && <Clock className="h-3 w-3" />}
                          {job.status}
                        </span>
                      </td>
                      <td className="max-w-[200px] py-3 pr-3">
                        <p className="font-mono">{job.tentativas}x</p>
                        {job.ultimoErro && <p className="truncate text-[11px] text-red-600">{job.ultimoErro}</p>}
                        {job.reenviadoPor && <p className="text-[10px] text-slate-400">Reenvio: {job.reenviadoPor}</p>}
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex gap-1.5">
                          <button
                            onClick={() => handleBrowserPrintJob(job)}
                            disabled={busy}
                            className="rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 font-semibold text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                            title="Imprimir agora usando a impressora deste computador / navegador"
                          >
                            <Printer className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => setPreviewJob(job)}
                            className="rounded-lg border border-stone-200 px-2 py-1 font-semibold hover:bg-stone-100 dark:border-slate-700"
                            title="Visualizar cupom térmico"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          {can('impressao_reimprimir') && (
                            <button
                              onClick={() => handleReprint(job)}
                              disabled={busy}
                              className="rounded-lg border border-stone-200 px-2 py-1 font-semibold hover:bg-stone-100 dark:border-slate-700"
                              title="Reimprimir (autorizado)"
                            >
                              <RefreshCw className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => handleDeleteJob(job)}
                              disabled={busy}
                              className="rounded-lg border border-red-200 bg-red-50 px-2 py-1 font-semibold text-red-600 hover:bg-red-100 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-400"
                              title="Excluir impressão da fila (somente administrador)"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Receipt Preview Modal */}
      {previewJob && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl dark:bg-[#181B1F]">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-extrabold">Cupom Térmico ESC/POS — {previewJob.setorNome}</h3>
              <button onClick={() => setPreviewJob(null)} className="rounded-lg p-1 hover:bg-stone-100">
                <X className="h-4 w-4" />
              </button>
            </div>
            <pre className="cp-receipt max-h-[65vh] overflow-y-auto rounded-xl border border-stone-300 p-4 text-xs shadow-inner">
              {previewJob.textoCupom}
            </pre>
            <p className="mt-2 font-mono text-[10px] text-slate-400">
              IdempotencyKey: {previewJob.idempotencyKey} · Buffer ESC/POS: {previewJob.escposBase64?.length || 0} chars
              b64
            </p>
          </div>
        </div>
      )}

      {/* Printer Edit/Create Modal (Wi-Fi, Rede LAN, USB) */}
      {printerModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/55 p-4">
          <div className="my-auto w-full max-w-xl rounded-2xl bg-white p-6 shadow-2xl dark:bg-[#181B1F]">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold">
                {printerModal.id ? 'Configurar Impressora Térmica' : 'Nova Impressora Térmica'}
              </h3>
              <button
                onClick={() => setPrinterModal(null)}
                className="rounded-lg p-1 text-slate-500 hover:bg-stone-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              {/* Connection Type Selector Cards */}
              <div>
                <label className="cp-label">Modo de Conexão da Impressora</label>
                <div className="mt-1 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {(
                    [
                      {
                        id: 'navegador' as TipoConexaoImpressora,
                        title: 'PC / Navegador',
                        subtitle: 'Mais fácil (Windows/Mac)',
                        badge: 'Mais Fácil',
                        icon: Monitor,
                      },
                      {
                        id: 'usb' as TipoConexaoImpressora,
                        title: 'USB Direto',
                        subtitle: 'Cabo USB no PC',
                        badge: '',
                        icon: Usb,
                      },
                      {
                        id: 'wifi' as TipoConexaoImpressora,
                        title: 'Wi-Fi',
                        subtitle: 'Sem fio (Roteador)',
                        badge: '',
                        icon: Wifi,
                      },
                      {
                        id: 'rede' as TipoConexaoImpressora,
                        title: 'Rede Local',
                        subtitle: 'Cabo Ethernet LAN',
                        badge: '',
                        icon: Network,
                      },
                    ] as const
                  ).map((opt) => {
                    const Icon = opt.icon;
                    const active = (printerModal.conexao || 'rede') === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          setPrinterModal({
                            ...printerModal,
                            conexao: opt.id,
                            porta: printerModal.porta || 9100,
                            timeoutMs: opt.id === 'wifi' ? 6000 : 4000,
                          })
                        }
                        className={`relative flex flex-col items-start rounded-xl border p-3 text-left transition ${
                          active
                            ? 'border-brand-600 bg-brand-50/70 ring-2 ring-brand-500/20 dark:border-brand-500 dark:bg-brand-950/30'
                            : 'border-stone-200 hover:bg-stone-50 dark:border-slate-700 dark:hover:bg-slate-800/60'
                        }`}
                      >
                        {opt.badge && (
                          <span className="absolute right-2 top-2 rounded-full bg-emerald-100 px-1.5 py-0.5 text-[9px] font-extrabold text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300">
                            {opt.badge}
                          </span>
                        )}
                        <Icon
                          className={`h-5 w-5 ${
                            active ? 'text-brand-600 dark:text-brand-400' : 'text-slate-500'
                          }`}
                        />
                        <span className="mt-1.5 text-xs font-extrabold">{opt.title}</span>
                        <span className="text-[10px] text-slate-500">{opt.subtitle}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Name & Sector */}
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="cp-label">Nome da Impressora</label>
                  <input
                    value={printerModal.nome || ''}
                    onChange={(e) => setPrinterModal({ ...printerModal, nome: e.target.value })}
                    placeholder={
                      printerModal.conexao === 'navegador'
                        ? 'Ex: Impressora do Caixa / Balcão'
                        : printerModal.conexao === 'wifi'
                        ? 'Ex: Impressora Wi-Fi Bar'
                        : 'Ex: Impressora Cozinha / Japonês'
                    }
                    className="cp-input"
                  />
                </div>
                <div>
                  <label className="cp-label">Setor de Produção</label>
                  <select
                    value={printerModal.setorId || ''}
                    onChange={(e) => setPrinterModal({ ...printerModal, setorId: e.target.value })}
                    className="cp-input"
                  >
                    {setores.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.nome}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Brand / Model with quick chips */}
              <div>
                <label className="cp-label">Marca / Modelo (Opcional)</label>
                <input
                  value={printerModal.modelo || ''}
                  onChange={(e) => setPrinterModal({ ...printerModal, modelo: e.target.value })}
                  placeholder="Ex: Epson TM-T20X Wi-Fi, Elgin i9, Bematech MP-4200 TH"
                  className="cp-input"
                />
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {MODEL_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setPrinterModal({ ...printerModal, modelo: preset })}
                      className="rounded-md bg-stone-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 hover:bg-stone-200 dark:bg-slate-800 dark:text-slate-300"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              {/* PC / Navegador, USB Click-to-Select, or Wi-Fi/LAN Configuration */}
              {printerModal.conexao === 'navegador' ? (
                <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 dark:border-emerald-900/50 dark:bg-emerald-950/20">
                  <div className="flex items-start gap-2.5 text-xs text-emerald-900 dark:text-emerald-200">
                    <Monitor className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    <div>
                      <p className="font-extrabold">
                        Sem código técnico: funciona com qualquer impressora já instalada no seu computador!
                      </p>
                      <p className="mt-0.5 text-[11px] opacity-90">
                        Não precisa digitar IP nem caminho USB. Ao clicar em <strong>Teste de Impressão</strong> ou imprimir um pedido, o navegador abre a janela padrão do Windows/Mac para você escolher a impressora disponível.
                      </p>
                    </div>
                  </div>
                  <div>
                    <label className="cp-label">Nome de referência no PC (Opcional)</label>
                    <input
                      value={printerModal.usbLabel || ''}
                      onChange={(e) => setPrinterModal({ ...printerModal, usbLabel: e.target.value })}
                      placeholder="Ex: Epson do Caixa (Windows)"
                      className="cp-input"
                    />
                  </div>
                </div>
              ) : printerModal.conexao === 'usb' ? (
                <div className="space-y-3 rounded-xl border border-purple-200 bg-purple-50/50 p-3.5 dark:border-purple-900/50 dark:bg-purple-950/20">
                  <div>
                    <p className="text-xs font-extrabold text-slate-900 dark:text-white">
                      Selecionar Impressora USB Disponível
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                      Clique no botão abaixo para escolher a impressora conectada no seu computador, sem precisar digitar códigos.
                    </p>
                  </div>

                  {printerModal.usbDevice && (
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs dark:border-emerald-800 dark:bg-emerald-950/40">
                      <div className="min-w-0">
                        <p className="font-extrabold text-emerald-900 dark:text-emerald-200">
                          Selecionada: {printerModal.usbLabel || printerModal.usbDevice}
                        </p>
                        <p className="truncate font-mono text-[10px] text-emerald-700 dark:text-emerald-400">
                          {printerModal.usbDevice}
                        </p>
                      </div>
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handlePickWebUsb(false)}
                      className="cp-btn-primary bg-purple-600 text-xs hover:bg-purple-700"
                    >
                      <Usb className="h-4 w-4" />
                      Selecionar Impressora USB Conectada
                    </button>
                    {isWebUsbSupported() && (
                      <button
                        type="button"
                        onClick={() => handlePickWebUsb(true)}
                        className="text-[11px] font-bold text-purple-700 hover:underline dark:text-purple-300"
                      >
                        Não apareceu? Mostrar todos dispositivos USB
                      </button>
                    )}
                  </div>

                  {authorizedUsbDevices.length > 0 && (
                    <div>
                      <p className="mb-1.5 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                        Dispositivos USB já autorizados neste navegador:
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {authorizedUsbDevices.map((dev) => (
                          <button
                            key={dev.usbDevice}
                            type="button"
                            onClick={() =>
                              setPrinterModal({
                                ...printerModal,
                                nome: printerModal.nome?.trim() ? printerModal.nome : dev.usbLabel,
                                usbDevice: dev.usbDevice,
                                usbLabel: dev.usbLabel,
                                usbVendorId: dev.usbVendorId,
                                usbProductId: dev.usbProductId,
                                usbSerialNumber: dev.usbSerialNumber,
                              })
                            }
                            className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                              printerModal.usbDevice === dev.usbDevice
                                ? 'border-purple-600 bg-purple-600 text-white'
                                : 'border-purple-200 bg-white text-purple-800 hover:bg-purple-100 dark:border-purple-800 dark:bg-slate-800 dark:text-purple-200'
                            }`}
                          >
                            {dev.usbLabel}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {discovery.discoveredUsbPrinters.length > 0 && (
                    <div>
                      <p className="mb-1.5 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                        Impressoras instaladas no computador (detectadas pelo Agente Local):
                      </p>
                      <div className="grid gap-1.5 sm:grid-cols-2">
                        {discovery.discoveredUsbPrinters.map((u) => (
                          <button
                            key={`modal-usb:${u.devicePath}`}
                            type="button"
                            onClick={() => handleSelectDiscoveredUsb(u)}
                            className={`flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-left text-xs transition ${
                              printerModal.usbDevice === u.devicePath
                                ? 'border-purple-600 bg-purple-600 text-white'
                                : 'border-stone-200 bg-white hover:bg-stone-50 dark:border-slate-700 dark:bg-slate-800'
                            }`}
                          >
                            <span className="truncate font-bold">{u.name}</span>
                            <span className="ml-2 shrink-0 text-[10px] opacity-80">
                              {u.isDefault ? 'Padrão' : 'Selecionar'}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-amber-50 p-2.5 text-[11px] text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                    <span>
                      Quer usar a lista normal do Windows/Mac sem configurar cabo USB?
                    </span>
                    <button
                      type="button"
                      onClick={() => setPrinterModal({ ...printerModal, conexao: 'navegador' })}
                      className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-700"
                    >
                      Mudar para PC / Navegador
                    </button>
                  </div>

                  <div>
                    <button
                      type="button"
                      onClick={() => setShowManualUsbInput((v) => !v)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                    >
                      {showManualUsbInput ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                      Digitar caminho ou nome no Spooler manualmente (avançado)
                    </button>
                    {showManualUsbInput && (
                      <input
                        value={printerModal.usbDevice || ''}
                        onChange={(e) => setPrinterModal({ ...printerModal, usbDevice: e.target.value })}
                        placeholder="Ex: EPSON TM-T20X Receipt, /dev/usb/lp0 ou Epson_TM_T20"
                        className="cp-input mt-2 font-mono text-xs"
                      />
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-3 rounded-xl border border-stone-200 bg-stone-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/40">
                  {printerModal.conexao === 'wifi' && (
                    <>
                      <div className="flex items-start gap-2 rounded-lg bg-sky-100/80 p-2.5 text-[11px] text-sky-900 dark:bg-sky-950/60 dark:text-sky-200">
                        <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" />
                        <span>
                          <strong>Dica Wi-Fi:</strong> Ligue a impressora pressionando o botão <strong>FEED</strong> por
                          3s para imprimir a folha de diagnóstico com o IP atual. Conecte-a preferencialmente na rede{' '}
                          <strong>2.4 GHz</strong> e fixe o IP no roteador.
                        </span>
                      </div>
                      <div>
                        <label className="cp-label">Nome da Rede Wi-Fi (SSID do Restaurante)</label>
                        <input
                          value={printerModal.wifiSsid || ''}
                          onChange={(e) => setPrinterModal({ ...printerModal, wifiSsid: e.target.value })}
                          placeholder="Ex: Restaurante_Operacao_2.4G"
                          className="cp-input"
                        />
                      </div>
                    </>
                  )}

                  <div className="grid grid-cols-3 gap-3">
                    <div className="col-span-2">
                      <label className="cp-label">
                        {printerModal.conexao === 'wifi'
                          ? 'Endereço IP Wi-Fi ou Hostname'
                          : 'Endereço IP na Rede (LAN) ou Hostname'}
                      </label>
                      <input
                        value={printerModal.ip || ''}
                        onChange={(e) => setPrinterModal({ ...printerModal, ip: e.target.value })}
                        placeholder="192.168.1.120 ou impressora-bar.local"
                        className="cp-input font-mono"
                      />
                    </div>
                    <div>
                      <label className="cp-label">Porta TCP</label>
                      <input
                        type="number"
                        min={1}
                        max={65535}
                        value={printerModal.porta || 9100}
                        onChange={(e) => setPrinterModal({ ...printerModal, porta: Number(e.target.value) })}
                        className="cp-input font-mono"
                      />
                    </div>
                  </div>

                  {/* Quick TCP Port Presets & Discovered IPs */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] font-semibold text-slate-500">Portas comuns:</span>
                      {[
                        { port: 9100, label: '9100 (Raw ESC/POS)' },
                        { port: 9101, label: '9101' },
                        { port: 515, label: '515 (LPD)' },
                      ].map((p) => (
                        <button
                          key={p.port}
                          type="button"
                          onClick={() => setPrinterModal({ ...printerModal, porta: p.port })}
                          className={`rounded px-2 py-0.5 font-mono text-[10px] font-bold ${
                            Number(printerModal.porta || 9100) === p.port
                              ? 'bg-brand-600 text-white'
                              : 'bg-white text-slate-600 hover:bg-stone-200 dark:bg-slate-800 dark:text-slate-300'
                          }`}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>

                    {discovery.discoveredPrinters.length > 0 && (
                      <select
                        value=""
                        onChange={(e) => {
                          if (!e.target.value) return;
                          const [ip, porta] = e.target.value.split(':');
                          setPrinterModal({ ...printerModal, ip, porta: Number(porta || 9100) });
                        }}
                        className="rounded-lg border border-sky-300 bg-white px-2 py-1 text-[11px] font-semibold text-sky-800 dark:border-sky-800 dark:bg-slate-800 dark:text-sky-300"
                      >
                        <option value="">Selecionar IP encontrado ({discovery.discoveredPrinters.length})</option>
                        {discovery.discoveredPrinters.map((dp) => (
                          <option key={`${dp.ip}:${dp.porta}`} value={`${dp.ip}:${dp.porta}`}>
                            {dp.ip}:{dp.porta} {dp.hostname ? `(${dp.hostname})` : ''}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  <div className="grid gap-3 pt-1 sm:grid-cols-2">
                    <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800/70">
                      <input
                        type="checkbox"
                        checked={printerModal.ipFixo !== false}
                        onChange={(e) => setPrinterModal({ ...printerModal, ipFixo: e.target.checked })}
                        className="h-4 w-4 rounded border-stone-300 text-brand-600"
                      />
                      <span className="font-semibold">IP Fixo / Reservado no Roteador</span>
                    </label>
                    <div>
                      <label className="cp-label">Timeout de Resposta (ms)</label>
                      <input
                        type="number"
                        min={1500}
                        max={20000}
                        step={500}
                        value={printerModal.timeoutMs || (printerModal.conexao === 'wifi' ? 6000 : 4000)}
                        onChange={(e) => setPrinterModal({ ...printerModal, timeoutMs: Number(e.target.value) })}
                        className="cp-input py-1.5 font-mono text-xs"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Paper Width, Copies & Failover */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div>
                  <label className="cp-label">Largura do Papel</label>
                  <select
                    value={printerModal.larguraMm || 80}
                    onChange={(e) =>
                      setPrinterModal({ ...printerModal, larguraMm: Number(e.target.value) as 80 | 58 })
                    }
                    className="cp-input"
                  >
                    <option value={80}>80 mm (48 col)</option>
                    <option value={58}>58 mm (32 col)</option>
                  </select>
                </div>
                <div>
                  <label className="cp-label">Vias por Pedido</label>
                  <input
                    type="number"
                    min={1}
                    max={5}
                    value={printerModal.vias || 1}
                    onChange={(e) => setPrinterModal({ ...printerModal, vias: Number(e.target.value) })}
                    className="cp-input"
                  />
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <label className="cp-label">Impressora Reserva</label>
                  <select
                    value={printerModal.impressoraReservaId || ''}
                    onChange={(e) =>
                      setPrinterModal({ ...printerModal, impressoraReservaId: e.target.value || null })
                    }
                    className="cp-input"
                  >
                    <option value="">Nenhuma</option>
                    {impressoras
                      .filter((p) => p.id !== printerModal.id)
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.nome} ({p.setorNome})
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold">
                <input
                  type="checkbox"
                  checked={printerModal.ativa !== false}
                  onChange={(e) => setPrinterModal({ ...printerModal, ativa: e.target.checked })}
                  className="h-4 w-4 rounded border-stone-300 text-brand-600"
                />
                Impressora ativa para receber novos pedidos automaticamente
              </label>
            </div>

            <div className="mt-6 flex justify-end gap-2 border-t border-stone-200 pt-4 dark:border-slate-800">
              <button onClick={() => setPrinterModal(null)} className="cp-btn-secondary">
                Cancelar
              </button>
              <button onClick={handleSavePrinter} disabled={busy} className="cp-btn-primary">
                {printerModal.id ? 'Salvar Alterações' : 'Cadastrar Impressora'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
