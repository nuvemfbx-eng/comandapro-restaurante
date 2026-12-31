import React, { useMemo, useState } from 'react';
import {
  Lock,
  Unlock,
  Plus,
  Trash2,
  Receipt,
  Users,
  ArrowDownCircle,
  ArrowUpCircle,
  Percent,
  CheckCircle2,
  QrCode,
  Search,
  ShieldCheck,
  X,
  BellRing,
} from 'lucide-react';
import { useRestaurant } from '../context/RestaurantContext';
import { apiRequest } from '../lib/api';
import { formatComandaNumber, parseComandaNumericCode } from '../lib/cpf';
import { QrComandaScannerModal } from '../components/QrComandaScannerModal';
import {
  Comanda,
  FORMA_PAGAMENTO_LABELS,
  FormaPagamento,
  formatBRL,
  formatDateTimeBR,
  formatTimeBR,
} from '../types/domain';

interface PaymentLine {
  id: string;
  formaPagamento: FormaPagamento;
  valor: number;
  valorRecebido: number;
  pagadorLabel: string;
}

export function CaixaPage() {
  const {
    staffUser,
    caixas,
    movimentacoesCaixa,
    pagamentos,
    comandas,
    itensPedido,
    can,
    notify,
  } = useRestaurant();

  const myUid = staffUser?.uid || staffUser?.id || '';
  const openCaixa = useMemo(
    () => caixas.find((c) => c.status === 'aberto' && (c.usuarioId === myUid || staffUser?.cargo === 'ADMIN')) || null,
    [caixas, myUid, staffUser]
  );

  const openComandas = useMemo(
    () =>
      comandas
        .filter((c) => c.status === 'aberta' || c.status === 'aguardando_pagamento')
        .sort((a, b) => {
          const aPend = a.fechamentoGarcom?.statusConferencia === 'pendente' ? 0 : 1;
          const bPend = b.fechamentoGarcom?.statusConferencia === 'pendente' ? 0 : 1;
          if (aPend !== bPend) return aPend - bPend;
          return Number(a.numero) - Number(b.numero);
        }),
    [comandas]
  );

  const pendingWaiterClosures = useMemo(
    () => openComandas.filter((c) => c.fechamentoGarcom?.statusConferencia === 'pendente'),
    [openComandas]
  );

  const [searchQuery, setSearchQuery] = useState('');
  const [qrScannerOpen, setQrScannerOpen] = useState(false);
  const [lastExitPassBanner, setLastExitPassBanner] = useState<{
    numero: number;
    clienteNome: string;
    mesaInfo: string;
  } | null>(null);

  const filteredOpenComandas = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return openComandas;
    const numParsed = parseComandaNumericCode(q);
    return openComandas.filter((c) => {
      if (numParsed && Number(c.numero) === numParsed) return true;
      if (String(c.numero).includes(q)) return true;
      if ((c.clienteNome || '').toLowerCase().includes(q)) return true;
      if ((c.clienteCpfMascarado || '').toLowerCase().includes(q)) return true;
      if ((c.mesaNumero || '').toLowerCase().includes(q)) return true;
      return false;
    });
  }, [openComandas, searchQuery]);

  const [selectedComandaId, setSelectedComandaId] = useState<string>('');
  const selectedComanda = useMemo(
    () =>
      openComandas.find((c) => c.id === selectedComandaId) ||
      filteredOpenComandas[0] ||
      openComandas[0] ||
      null,
    [openComandas, filteredOpenComandas, selectedComandaId]
  );

  // Outras comandas individuais ainda abertas na mesma mesa
  const siblingComandasOnTable = useMemo(() => {
    if (!selectedComanda || !selectedComanda.mesaId) return [];
    return openComandas.filter(
      (c) => c.id !== selectedComanda.id && c.mesaId === selectedComanda.mesaId
    );
  }, [openComandas, selectedComanda]);

  const selectedItens = useMemo(
    () => (selectedComanda ? itensPedido.filter((i) => i.comandaId === selectedComanda.id) : []),
    [itensPedido, selectedComanda]
  );

  const selectedPags = useMemo(
    () => (selectedComanda ? pagamentos.filter((p) => p.comandaId === selectedComanda.id) : []),
    [pagamentos, selectedComanda]
  );

  // Shift modals
  const [openShiftModal, setOpenShiftModal] = useState(false);
  const [fundoInicial, setFundoInicial] = useState('200');
  const [obsAbertura, setObsAbertura] = useState('');

  const [movModal, setMovModal] = useState<'sangria' | 'suprimento' | 'reforco' | 'retirada' | null>(null);
  const [movValor, setMovValor] = useState('');
  const [movMotivo, setMovMotivo] = useState('');

  const [closeShiftModal, setCloseShiftModal] = useState(false);
  const [countedTotals, setCountedTotals] = useState<Record<FormaPagamento, string>>({
    dinheiro: '',
    pix: '',
    debito: '',
    credito: '',
    voucher: '',
    outro: '',
  });

  // Discount & Split Payment state
  const [descontoInput, setDescontoInput] = useState('');
  const [descontoMotivo, setDescontoMotivo] = useState('');
  const [splitPeople, setSplitPeople] = useState(2);
  const [paymentLines, setPaymentLines] = useState<PaymentLine[]>([]);
  const [busy, setBusy] = useState(false);

  const saldoRestante = selectedComanda
    ? Math.max(0, Math.round((selectedComanda.total - (selectedComanda.valorPago || 0)) * 100) / 100)
    : 0;

  // Reset default payment line when switching comanda (pre-fills from waiter closure if present)
  React.useEffect(() => {
    if (selectedComanda) {
      const rem = Math.max(0, Math.round((selectedComanda.total - (selectedComanda.valorPago || 0)) * 100) / 100);
      const fg = selectedComanda.fechamentoGarcom;
      if (fg?.statusConferencia === 'pendente' && Array.isArray(fg.pagamentosInformados) && fg.pagamentosInformados.length > 0) {
        setPaymentLines(
          fg.pagamentosInformados.map((p, idx) => ({
            id: `fg-${idx}-${Date.now()}`,
            formaPagamento: p.formaPagamento,
            valor: p.valor,
            valorRecebido: p.valorRecebido || p.valor,
            pagadorLabel:
              p.pagadorLabel || selectedComanda.clienteNome || `Garçom (${fg.garcomNome.split(' ')[0]})`,
          }))
        );
      } else {
        setPaymentLines([
          {
            id: 'p-1',
            formaPagamento: 'pix',
            valor: rem,
            valorRecebido: rem,
            pagadorLabel: selectedComanda.clienteNome || 'Cliente 1',
          },
        ]);
      }
      setDescontoInput(String(selectedComanda.desconto || ''));
      setDescontoMotivo(selectedComanda.descontoMotivo || '');
    } else {
      setPaymentLines([]);
    }
  }, [selectedComanda?.id, selectedComanda?.total, selectedComanda?.valorPago, selectedComanda?.fechamentoGarcom?.fechadoEm]);

  const shiftStats = useMemo(() => {
    if (!openCaixa) return null;
    const shiftPags = pagamentos.filter((p) => p.caixaId === openCaixa.id);
    const shiftMovs = movimentacoesCaixa.filter((m) => m.caixaId === openCaixa.id);
    const byMethod: Record<FormaPagamento, number> = {
      dinheiro: Number(openCaixa.valorInicial || 0),
      pix: 0,
      debito: 0,
      credito: 0,
      voucher: 0,
      outro: 0,
    };
    for (const p of shiftPags) {
      byMethod[p.formaPagamento] = (byMethod[p.formaPagamento] || 0) + Number(p.valor || 0);
    }
    for (const m of shiftMovs) {
      if (m.tipo === 'suprimento' || m.tipo === 'reforco') byMethod.dinheiro += Number(m.valor || 0);
      if (m.tipo === 'sangria' || m.tipo === 'retirada') byMethod.dinheiro -= Number(m.valor || 0);
    }
    const total = Object.values(byMethod).reduce((a, b) => a + b, 0);
    return { byMethod, total, shiftMovs, shiftPags };
  }, [openCaixa, pagamentos, movimentacoesCaixa]);

  const handleSelectByComandaNumber = (numero: number) => {
    const foundOpen = openComandas.find((c) => Number(c.numero) === numero);
    if (foundOpen) {
      setSelectedComandaId(foundOpen.id);
      setSearchQuery(String(numero));
      notify(
        'info',
        `Comanda #${formatComandaNumber(numero)} selecionada`,
        `${foundOpen.clienteNome || 'Cliente'} · Saldo: ${formatBRL(
          Math.max(0, foundOpen.total - (foundOpen.valorPago || 0))
        )}`
      );
      return;
    }

    // Verifica se já foi paga recentemente (conferência de passe de saída!)
    const closedPaid = comandas.find(
      (c) => Number(c.numero) === numero && c.status === 'fechada'
    );
    if (closedPaid) {
      setLastExitPassBanner({
        numero: closedPaid.numero,
        clienteNome: closedPaid.clienteNome || 'Cliente',
        mesaInfo:
          closedPaid.mesaNumero && closedPaid.mesaNumero !== 'AVULSA'
            ? `Mesa ${closedPaid.mesaNumero}`
            : 'Comanda Avulsa',
      });
      notify(
        'success',
        `SAÍDA LIBERADA — Comanda #${formatComandaNumber(numero)}`,
        `${closedPaid.clienteNome || 'Cliente'} já quitou esta comanda.`
      );
      return;
    }

    notify('warning', `Comanda #${formatComandaNumber(numero)} não localizada`, 'Nenhuma comanda aberta com este número.');
  };

  const handleOpenShift = async () => {
    setBusy(true);
    try {
      await apiRequest('/api/caixas/abrir', {
        method: 'POST',
        body: { valorInicial: Number(fundoInicial) || 0, observacoes: obsAbertura },
      });
      notify('success', 'Caixa aberto com sucesso!');
      setOpenShiftModal(false);
    } catch (err) {
      notify('error', 'Erro ao abrir caixa', err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleMovimentacao = async () => {
    if (!openCaixa || !movModal) return;
    setBusy(true);
    try {
      await apiRequest(`/api/caixas/${openCaixa.id}/movimentacao`, {
        method: 'POST',
        body: { tipo: movModal, valor: Number(movValor), motivo: movMotivo },
      });
      notify('success', `${movModal.toUpperCase()} registrada`);
      setMovModal(null);
      setMovValor('');
      setMovMotivo('');
    } catch (err) {
      notify('error', 'Erro', err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleCloseShift = async () => {
    if (!openCaixa || !shiftStats) return;
    setBusy(true);
    try {
      const totaisInformados: Record<string, number> = {};
      (Object.keys(FORMA_PAGAMENTO_LABELS) as FormaPagamento[]).forEach((k) => {
        totaisInformados[k] =
          countedTotals[k] !== '' ? Number(countedTotals[k]) : shiftStats.byMethod[k];
      });
      const resp = await apiRequest<{ divergencia: number }>(`/api/caixas/${openCaixa.id}/fechar`, {
        method: 'POST',
        body: { totaisInformados },
      });
      notify(
        resp.divergencia === 0 ? 'success' : 'warning',
        'Turno de caixa encerrado',
        `Divergência apurada: ${formatBRL(resp.divergencia)}`
      );
      setCloseShiftModal(false);
    } catch (err) {
      notify('error', 'Erro ao fechar caixa', err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const applySplitEqual = (n: number) => {
    const count = Math.max(2, Math.min(12, n));
    const each = Math.floor((saldoRestante / count) * 100) / 100;
    const remainder = Math.round((saldoRestante - each * count) * 100) / 100;
    const methods: FormaPagamento[] = ['pix', 'credito', 'debito', 'dinheiro'];
    const lines: PaymentLine[] = Array.from({ length: count }).map((_, idx) => {
      const val = idx === 0 ? Math.round((each + remainder) * 100) / 100 : each;
      return {
        id: `split-${Date.now()}-${idx}`,
        formaPagamento: methods[idx % methods.length],
        valor: val,
        valorRecebido: val,
        pagadorLabel: `Pessoa ${idx + 1}`,
      };
    });
    setPaymentLines(lines);
  };

  const handleApplyDiscountOrService = async (updates: {
    desconto?: number;
    descontoMotivo?: string;
    taxaServicoAtiva?: boolean;
  }) => {
    if (!selectedComanda) return;
    setBusy(true);
    try {
      await apiRequest(`/api/comandas/${selectedComanda.id}`, {
        method: 'PATCH',
        body: updates,
      });
      notify('success', 'Comanda atualizada');
    } catch (err) {
      notify('error', 'Operação negada', err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmPayments = async () => {
    if (!openCaixa || !selectedComanda || paymentLines.length === 0 || busy) return;
    const closingComanda: Comanda = selectedComanda;
    const remainingSiblingsCount = siblingComandasOnTable.length;
    setBusy(true);
    try {
      const resp = await apiRequest<{ quitada: boolean; saldoPendente: number }>(
        `/api/comandas/${closingComanda.id}/pagamentos`,
        {
          method: 'POST',
          body: {
            caixaId: openCaixa.id,
            pagamentos: paymentLines.map((p) => ({
              formaPagamento: p.formaPagamento,
              valor: Number(p.valor),
              valorRecebido: Number(p.valorRecebido || p.valor),
              pagadorLabel: p.pagadorLabel,
            })),
          },
        }
      );
      if (resp.quitada) {
        setSearchQuery('');
        setLastExitPassBanner({
          numero: closingComanda.numero,
          clienteNome: closingComanda.clienteNome || 'Cliente',
          mesaInfo:
            closingComanda.mesaNumero && closingComanda.mesaNumero !== 'AVULSA'
              ? remainingSiblingsCount > 0
                ? `Mesa ${closingComanda.mesaNumero} (permanece ocupada p/ mais ${remainingSiblingsCount} comanda(s))`
                : `Mesa ${closingComanda.mesaNumero} liberada`
              : 'Comanda Avulsa encerrada',
        });
      }
      notify(
        'success',
        resp.quitada
          ? `Comanda #${formatComandaNumber(closingComanda.numero)} PAGA — SAÍDA LIBERADA!`
          : 'Pagamento parcial registrado',
        resp.quitada
          ? remainingSiblingsCount > 0
            ? `Mesa ${closingComanda.mesaNumero} segue aberta para as demais ${remainingSiblingsCount} comanda(s).`
            : closingComanda.mesaId
            ? `Todas as comandas pagas — Mesa ${closingComanda.mesaNumero} liberada automaticamente.`
            : 'Passe de saída liberado.'
          : `Saldo pendente: ${formatBRL(resp.saldoPendente)}`
      );
    } catch (err) {
      notify('error', 'Erro no pagamento', err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleRejectWaiterClosure = async (comanda: Comanda) => {
    if (busy) return;
    const motivo = window.prompt(
      `Motivo para devolver a Comanda #${formatComandaNumber(comanda.numero)} ao garçom:`,
      'Valor ou forma de pagamento divergente'
    );
    if (motivo === null) return;
    setBusy(true);
    try {
      await apiRequest(`/api/comandas/${comanda.id}/rejeitar-fechamento`, {
        method: 'POST',
        body: { motivo: motivo.trim() || 'Divergência na conferência do Caixa' },
      });
      notify('info', `Comanda #${formatComandaNumber(comanda.numero)} devolvida ao garçom para correção.`);
    } catch (err) {
      notify('error', 'Erro ao devolver fechamento', err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const totalInformadoLines = paymentLines.reduce((acc, p) => acc + (Number(p.valor) || 0), 0);

  return (
    <div className="space-y-5">
      {/* Shift Status Bar */}
      <div className="cp-card flex flex-wrap items-center justify-between gap-4 p-4 sm:p-5">
        <div className="flex items-center gap-3">
          <div
            className={`flex h-11 w-11 items-center justify-center rounded-2xl text-white ${
              openCaixa ? 'bg-emerald-600' : 'bg-slate-500'
            }`}
          >
            {openCaixa ? <Unlock className="h-5 w-5" /> : <Lock className="h-5 w-5" />}
          </div>
          <div>
            <h2 className="text-base font-extrabold">
              {openCaixa
                ? `Caixa Aberto — Operador: ${openCaixa.usuarioNome}`
                : 'Nenhum turno de caixa aberto'}
            </h2>
            <p className="text-xs text-slate-500">
              {openCaixa
                ? `Aberto em ${formatDateTimeBR(openCaixa.abertoEm)} · Fundo inicial: ${formatBRL(openCaixa.valorInicial)} · Saldo em turno: ${formatBRL(shiftStats?.total || 0)}`
                : 'Abra seu turno de caixa para receber pagamentos e encerrar comandas individuais.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {!openCaixa ? (
            <button onClick={() => setOpenShiftModal(true)} className="cp-btn-primary">
              <Unlock className="h-4 w-4" />
              Abrir Caixa
            </button>
          ) : (
            <>
              {can('caixa_sangria') && (
                <>
                  <button onClick={() => setMovModal('suprimento')} className="cp-btn-secondary text-xs">
                    <ArrowUpCircle className="h-4 w-4 text-emerald-600" />
                    Suprimento / Reforço
                  </button>
                  <button onClick={() => setMovModal('sangria')} className="cp-btn-secondary text-xs">
                    <ArrowDownCircle className="h-4 w-4 text-red-600" />
                    Sangria / Retirada
                  </button>
                </>
              )}
              <button
                onClick={() => {
                  if (shiftStats) {
                    const prefill: Record<FormaPagamento, string> = {
                      dinheiro: shiftStats.byMethod.dinheiro.toFixed(2),
                      pix: shiftStats.byMethod.pix.toFixed(2),
                      debito: shiftStats.byMethod.debito.toFixed(2),
                      credito: shiftStats.byMethod.credito.toFixed(2),
                      voucher: shiftStats.byMethod.voucher.toFixed(2),
                      outro: shiftStats.byMethod.outro.toFixed(2),
                    };
                    setCountedTotals(prefill);
                  }
                  setCloseShiftModal(true);
                }}
                className="cp-btn-danger text-xs"
              >
                <Lock className="h-4 w-4" />
                Fechar Caixa
              </button>
            </>
          )}
        </div>
      </div>

      {/* Passe de Saída Liberado Banner */}
      {lastExitPassBanner && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border-2 border-emerald-400 bg-emerald-50 px-4 py-3 text-xs dark:border-emerald-800 dark:bg-emerald-950/35">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-6 w-6 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <div>
              <p className="text-sm font-extrabold text-emerald-900 dark:text-emerald-200">
                PASSE DE SAÍDA LIBERADO — Comanda #{formatComandaNumber(lastExitPassBanner.numero)} ({lastExitPassBanner.clienteNome})
              </p>
              <p className="text-emerald-800 dark:text-emerald-300">
                Conta 100% quitada · {lastExitPassBanner.mesaInfo}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setLastExitPassBanner(null)}
            className="rounded-lg p-1 text-emerald-700 hover:bg-emerald-100 dark:text-emerald-300"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Aviso de Contas Fechadas pelo Garçom Aguardando Conferência */}
      {pendingWaiterClosures.length > 0 && (
        <div className="rounded-2xl border-2 border-amber-400 bg-amber-50 p-4 dark:border-amber-700 dark:bg-amber-950/35">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500 text-white">
                <BellRing className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-extrabold text-amber-950 dark:text-amber-100">
                  {pendingWaiterClosures.length} conta(s) fechada(s) pelo garçom aguardando conferência e baixa!
                </p>
                <p className="text-xs text-amber-800 dark:text-amber-300">
                  Confira o valor, a forma de pagamento recebida e confirme para dar baixa no caixa.
                </p>
              </div>
            </div>
          </div>

          <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {pendingWaiterClosures.map((wc) => {
              const fg = wc.fechamentoGarcom!;
              const rem = Math.max(0, (wc.total || 0) - (wc.valorPago || 0));
              return (
                <div
                  key={`wc-${wc.id}`}
                  className="flex flex-col justify-between rounded-xl border border-amber-300 bg-white p-3 text-xs shadow-xs dark:border-amber-800 dark:bg-[#181B1F]"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-extrabold text-slate-900 dark:text-white">
                        {wc.mesaNumero && wc.mesaNumero !== 'AVULSA' ? `Mesa ${wc.mesaNumero} · ` : ''}
                        Comanda #{formatComandaNumber(wc.numero)}
                      </span>
                      <span className="font-mono text-sm font-extrabold text-emerald-700 dark:text-emerald-400">
                        {formatBRL(rem)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                      Garçom: <strong>{fg.garcomNome}</strong> · {formatTimeBR(fg.fechadoEm)}
                    </p>
                    <p className="mt-1 font-semibold text-slate-800 dark:text-slate-200">
                      Informado:{' '}
                      {fg.pagamentosInformados
                        .map((p) => `${FORMA_PAGAMENTO_LABELS[p.formaPagamento]} ${formatBRL(p.valor)}`)
                        .join(' + ')}
                    </p>
                    {fg.observacao && (
                      <p className="mt-0.5 italic text-slate-500">Obs: {fg.observacao}</p>
                    )}
                  </div>
                  <div className="mt-2.5 flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSelectedComandaId(wc.id)}
                      className="flex-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-extrabold text-white hover:bg-emerald-700"
                    >
                      Conferir e Dar Baixa
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleRejectWaiterClosure(wc)}
                      className="rounded-lg border border-red-200 px-2 py-1.5 text-[11px] font-bold text-red-600 hover:bg-red-50 dark:border-red-900/50 dark:text-red-400"
                      title="Devolver ao garçom"
                    >
                      Devolver
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Main PDV Split Grid */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left: Open Individual Comandas + Fast QR/Number Search */}
        <div className="cp-card p-4 lg:col-span-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-extrabold">
              Comandas em Aberto ({openComandas.length})
            </h3>
            <button
              type="button"
              onClick={() => setQrScannerOpen(true)}
              className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-2.5 py-1.5 text-xs font-extrabold text-white hover:bg-slate-800 dark:bg-brand-600"
            >
              <QrCode className="h-3.5 w-3.5" />
              Ler QR
            </button>
          </div>

          <div className="relative mt-2.5">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Nº comanda, cliente, CPF ou mesa..."
              className="cp-input py-2 pl-9 text-xs font-semibold"
            />
          </div>

          <div className="mt-3 max-h-[540px] space-y-2 overflow-y-auto pr-0.5">
            {filteredOpenComandas.length === 0 ? (
              <p className="py-10 text-center text-xs text-slate-400">
                Nenhuma comanda aberta encontrada.
              </p>
            ) : (
              filteredOpenComandas.map((c) => {
                const active = selectedComanda?.id === c.id;
                const rem = Math.max(0, c.total - (c.valorPago || 0));
                const waiterClosedPending = c.fechamentoGarcom?.statusConferencia === 'pendente';
                return (
                  <button
                    key={c.id}
                    onClick={() => setSelectedComandaId(c.id)}
                    className={`flex w-full items-center justify-between rounded-xl border p-3.5 text-left transition ${
                      active
                        ? 'border-brand-600 bg-brand-50/70 dark:bg-brand-900/25'
                        : waiterClosedPending
                        ? 'border-amber-300 bg-amber-50/50 hover:bg-amber-50 dark:border-amber-800 dark:bg-amber-950/20'
                        : 'border-stone-200 hover:bg-stone-50 dark:border-slate-800 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <div className="min-w-0 pr-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-md bg-slate-900 px-1.5 py-0.5 font-mono text-xs font-extrabold text-white dark:bg-brand-600">
                          #{formatComandaNumber(c.numero)}
                        </span>
                        <span className="truncate text-sm font-extrabold">
                          {c.clienteNome || `Mesa ${c.mesaNumero}`}
                        </span>
                        {waiterClosedPending ? (
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300">
                            Fechada p/ Garçom · Conferir
                          </span>
                        ) : c.status === 'aguardando_pagamento' ? (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                            Conta pedida
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-0.5 truncate text-xs text-slate-500">
                        {c.mesaNumero === 'AVULSA'
                          ? 'Avulsa'
                          : c.tipo === 'salao'
                          ? `Mesa ${c.mesaNumero}`
                          : c.mesaNumero}
                        {c.clienteCpfMascarado ? ` · CPF ${c.clienteCpfMascarado}` : ''} · {formatTimeBR(c.abertaEm)}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="font-mono text-sm font-extrabold text-brand-600">
                        {formatBRL(rem)}
                      </p>
                      {c.valorPago > 0 && (
                        <p className="text-[10px] text-emerald-600">Pago: {formatBRL(c.valorPago)}</p>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Checkout & Multi-Payment Panel */}
        <div className="cp-card p-5 lg:col-span-8">
          {!selectedComanda ? (
            <div className="py-16 text-center text-sm text-slate-400">
              Selecione ou escaneie o QR Code de uma Comanda Individual para fechar a conta.
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-4 dark:border-slate-800">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-xl bg-brand-600 px-2.5 py-1 font-mono text-sm font-extrabold text-white">
                      Comanda #{formatComandaNumber(selectedComanda.numero)}
                    </span>
                    <h3 className="text-lg font-extrabold">
                      {selectedComanda.clienteNome || 'Cliente'}
                    </h3>
                    <span className="rounded-lg bg-stone-100 px-2 py-0.5 text-xs font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {selectedComanda.mesaNumero === 'AVULSA'
                        ? 'Comanda Avulsa'
                        : selectedComanda.tipo === 'salao'
                        ? `Mesa ${selectedComanda.mesaNumero}`
                        : selectedComanda.mesaNumero}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {selectedComanda.clienteCpfMascarado ? `CPF ${selectedComanda.clienteCpfMascarado} · ` : ''}
                    {selectedComanda.clienteTelefone ? `Tel ${selectedComanda.clienteTelefone} · ` : ''}
                    Atendido por: {selectedComanda.garcomNome}
                  </p>
                </div>
                <button
                  onClick={async () => {
                    await apiRequest(`/api/comandas/${selectedComanda.id}/solicitar-conta`, {
                      method: 'POST',
                      body: { imprimirPreConta: true },
                    });
                    notify('success', 'Pré-conta enviada para impressora do Caixa');
                  }}
                  className="cp-btn-secondary text-xs"
                >
                  <Receipt className="h-4 w-4" />
                  Imprimir Pré-conta
                </button>
              </div>

              {selectedComanda.fechamentoGarcom?.statusConferencia === 'pendente' && (
                <div className="rounded-2xl border-2 border-emerald-400 bg-emerald-50/80 p-4 text-xs dark:border-emerald-800 dark:bg-emerald-950/30">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-extrabold text-emerald-900 dark:text-emerald-200">
                        Conferência do Fechamento do Garçom ({selectedComanda.fechamentoGarcom.garcomNome})
                      </p>
                      <p className="mt-0.5 text-emerald-800 dark:text-emerald-300">
                        Fechado às {formatTimeBR(selectedComanda.fechamentoGarcom.fechadoEm)} ·{' '}
                        <strong>
                          {selectedComanda.fechamentoGarcom.pagamentosInformados
                            .map((p) => `${FORMA_PAGAMENTO_LABELS[p.formaPagamento]} ${formatBRL(p.valor)}`)
                            .join(' + ')}
                        </strong>
                        {selectedComanda.fechamentoGarcom.observacao
                          ? ` · Obs: ${selectedComanda.fechamentoGarcom.observacao}`
                          : ''}
                      </p>
                      <p className="mt-1 text-[11px] text-emerald-700 dark:text-emerald-400">
                        Os valores abaixo já foram preenchidos com o que o garçom informou. Confira o recebimento e clique em <strong>Confirmar Pagamento e Encerrar Conta</strong> para dar baixa no caixa.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleRejectWaiterClosure(selectedComanda)}
                      className="rounded-xl border border-red-300 bg-white px-3 py-1.5 text-xs font-bold text-red-600 hover:bg-red-50 dark:border-red-900/60 dark:bg-slate-900 dark:text-red-400"
                    >
                      Devolver ao Garçom
                    </button>
                  </div>
                </div>
              )}

              {/* Aviso de outras comandas individuais abertas na mesma mesa */}
              {siblingComandasOnTable.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-200 bg-sky-50/80 px-3.5 py-2.5 text-xs text-sky-900 dark:border-sky-900/50 dark:bg-sky-950/30 dark:text-sky-200">
                  <span>
                    <strong>Mesa {selectedComanda.mesaNumero} compartilhada:</strong> há mais{' '}
                    {siblingComandasOnTable.length} comanda(s) ativa(s) nesta mesa (
                    {siblingComandasOnTable
                      .map((s) => `#${formatComandaNumber(s.numero)} ${s.clienteNome || ''}`.trim())
                      .join(', ')}
                    ). Quitar esta comanda libera a saída deste cliente e mantém a mesa aberta.
                  </span>
                </div>
              )}

              {/* Items breakdown */}
              <div className="max-h-44 overflow-y-auto rounded-xl border border-stone-200 p-3 text-xs dark:border-slate-800">
                {selectedItens.filter((i) => i.statusPreparo !== 'cancelado').length === 0 ? (
                  <p className="py-3 text-center text-slate-400">Nenhum consumo ativo nesta comanda.</p>
                ) : (
                  selectedItens
                    .filter((i) => i.statusPreparo !== 'cancelado')
                    .map((it) => (
                      <div key={it.id} className="flex justify-between py-1">
                        <span>
                          <strong>{it.quantidade}x</strong> {it.produtoNome}
                          {it.adicionais?.length > 0 && (
                            <span className="text-slate-400">
                              {' '}
                              (+{it.adicionais.map((a) => a.nome).join(', ')})
                            </span>
                          )}
                        </span>
                        <span className="font-mono font-semibold">{formatBRL(it.totalItem)}</span>
                      </div>
                    ))
                )}
              </div>

              {/* Service fee & Discount Controls */}
              <div className="grid gap-3 rounded-xl bg-stone-50 p-3.5 sm:grid-cols-2 dark:bg-slate-900/60">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold">Taxa de Serviço (Opcional)</p>
                    <p className="font-mono text-xs text-slate-500">{formatBRL(selectedComanda.taxaServico)}</p>
                  </div>
                  <button
                    onClick={() =>
                      handleApplyDiscountOrService({ taxaServicoAtiva: !selectedComanda.taxaServicoAtiva })
                    }
                    className={`rounded-xl px-3 py-1.5 text-xs font-bold ${
                      selectedComanda.taxaServicoAtiva
                        ? 'bg-emerald-600 text-white'
                        : 'bg-stone-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {selectedComanda.taxaServicoAtiva ? 'Ativa' : 'Removida'}
                  </button>
                </div>

                {can('caixa_desconto') && (
                  <div className="flex items-end gap-2">
                    <div className="flex-1">
                      <label className="text-[10px] font-bold uppercase text-slate-500">Desconto (R$)</label>
                      <input
                        type="number"
                        step="0.01"
                        value={descontoInput}
                        onChange={(e) => setDescontoInput(e.target.value)}
                        placeholder="0,00"
                        className="cp-input py-1.5 text-xs"
                      />
                    </div>
                    <div className="flex-1">
                      <label className="text-[10px] font-bold uppercase text-slate-500">Motivo</label>
                      <input
                        value={descontoMotivo}
                        onChange={(e) => setDescontoMotivo(e.target.value)}
                        placeholder="Cortesia / ajuste"
                        className="cp-input py-1.5 text-xs"
                      />
                    </div>
                    <button
                      disabled={busy}
                      onClick={() =>
                        handleApplyDiscountOrService({
                          desconto: Number(descontoInput) || 0,
                          descontoMotivo,
                        })
                      }
                      className="cp-btn-secondary px-3 py-1.5 text-xs"
                    >
                      <Percent className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {/* Financial Summary */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-stone-200 p-3 dark:border-slate-800">
                  <p className="text-[11px] text-slate-500">Consumo</p>
                  <p className="font-mono text-base font-bold">{formatBRL(selectedComanda.subtotal)}</p>
                </div>
                <div className="rounded-xl border border-stone-200 p-3 dark:border-slate-800">
                  <p className="text-[11px] text-slate-500">Total Final</p>
                  <p className="font-mono text-base font-extrabold">{formatBRL(selectedComanda.total)}</p>
                </div>
                <div className="rounded-xl border border-stone-200 p-3 dark:border-slate-800">
                  <p className="text-[11px] text-slate-500">Já Recebido</p>
                  <p className="font-mono text-base font-bold text-emerald-600">
                    {formatBRL(selectedComanda.valorPago || 0)}
                  </p>
                </div>
                <div className="rounded-xl border-2 border-brand-500/40 bg-brand-50/50 p-3 dark:bg-brand-900/20">
                  <p className="text-[11px] font-bold text-brand-700 dark:text-brand-300">Saldo Pendente</p>
                  <p className="font-mono text-base font-extrabold text-brand-700 dark:text-brand-300">
                    {formatBRL(saldoRestante)}
                  </p>
                </div>
              </div>

              {/* Split Bill & Combined Payments Builder */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-extrabold">
                    Formas de Pagamento (Combinado ou Dividido)
                  </h4>
                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-1 rounded-xl border border-stone-200 px-2 py-1 text-xs dark:border-slate-700">
                      <Users className="h-3.5 w-3.5 text-slate-400" />
                      <span>Dividir por</span>
                      <input
                        type="number"
                        min={2}
                        max={12}
                        value={splitPeople}
                        onChange={(e) => setSplitPeople(Number(e.target.value))}
                        className="w-10 bg-transparent text-center font-mono font-bold focus:outline-none"
                      />
                      <button
                        onClick={() => applySplitEqual(splitPeople)}
                        className="rounded-lg bg-slate-900 px-2 py-0.5 text-[11px] font-bold text-white dark:bg-white dark:text-slate-900"
                      >
                        Aplicar
                      </button>
                    </div>
                    <button
                      onClick={() =>
                        setPaymentLines((prev) => [
                          ...prev,
                          {
                            id: `p-${Date.now()}`,
                            formaPagamento: 'credito',
                            valor: Math.max(0, Math.round((saldoRestante - totalInformadoLines) * 100) / 100),
                            valorRecebido: Math.max(0, Math.round((saldoRestante - totalInformadoLines) * 100) / 100),
                            pagadorLabel: `Pagador ${prev.length + 1}`,
                          },
                        ])
                      }
                      className="cp-btn-secondary py-1.5 text-xs"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Adicionar Forma
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  {paymentLines.map((line, idx) => {
                    const troco =
                      line.formaPagamento === 'dinheiro'
                        ? Math.max(0, (Number(line.valorRecebido) || 0) - (Number(line.valor) || 0))
                        : 0;
                    return (
                      <div
                        key={line.id}
                        className="grid grid-cols-1 gap-2 rounded-xl border border-stone-200 p-3 sm:grid-cols-12 sm:items-center dark:border-slate-800"
                      >
                        <input
                          value={line.pagadorLabel}
                          onChange={(e) =>
                            setPaymentLines((prev) =>
                              prev.map((p, i) => (i === idx ? { ...p, pagadorLabel: e.target.value } : p))
                            )
                          }
                          className="cp-input py-1.5 text-xs sm:col-span-3"
                          placeholder="Pagador"
                        />
                        <select
                          value={line.formaPagamento}
                          onChange={(e) =>
                            setPaymentLines((prev) =>
                              prev.map((p, i) =>
                                i === idx ? { ...p, formaPagamento: e.target.value as FormaPagamento } : p
                              )
                            )
                          }
                          className="cp-input py-1.5 text-xs sm:col-span-3"
                        >
                          {(Object.keys(FORMA_PAGAMENTO_LABELS) as FormaPagamento[]).map((k) => (
                            <option key={k} value={k}>
                              {FORMA_PAGAMENTO_LABELS[k]}
                            </option>
                          ))}
                        </select>
                        <div className="sm:col-span-2">
                          <input
                            type="number"
                            step="0.01"
                            value={line.valor}
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              setPaymentLines((prev) =>
                                prev.map((p, i) =>
                                  i === idx ? { ...p, valor: val, valorRecebido: val } : p
                                )
                              );
                            }}
                            className="cp-input py-1.5 font-mono text-xs"
                            placeholder="Valor"
                          />
                        </div>
                        <div className="sm:col-span-3">
                          {line.formaPagamento === 'dinheiro' ? (
                            <div className="flex items-center gap-1.5">
                              <input
                                type="number"
                                step="0.01"
                                value={line.valorRecebido}
                                onChange={(e) =>
                                  setPaymentLines((prev) =>
                                    prev.map((p, i) =>
                                      i === idx ? { ...p, valorRecebido: Number(e.target.value) } : p
                                    )
                                  )
                                }
                                className="cp-input py-1.5 font-mono text-xs"
                                placeholder="Recebido"
                              />
                              <span className="shrink-0 font-mono text-[11px] font-bold text-emerald-600">
                                Troco {formatBRL(troco)}
                              </span>
                            </div>
                          ) : (
                            <span className="text-[11px] text-slate-400">Valor exato</span>
                          )}
                        </div>
                        <div className="text-right sm:col-span-1">
                          {paymentLines.length > 1 && (
                            <button
                              onClick={() => setPaymentLines((prev) => prev.filter((_, i) => i !== idx))}
                              className="rounded-lg p-1.5 text-red-500 hover:bg-red-50"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {selectedPags.length > 0 && (
                  <div className="rounded-xl bg-emerald-50/70 p-3 text-xs dark:bg-emerald-950/20">
                    <p className="font-bold text-emerald-800 dark:text-emerald-300">
                      Pagamentos já registrados nesta comanda:
                    </p>
                    {selectedPags.map((p) => (
                      <p key={p.id} className="text-emerald-700 dark:text-emerald-400">
                        • {p.pagadorLabel} — {FORMA_PAGAMENTO_LABELS[p.formaPagamento]}: {formatBRL(p.valor)}
                      </p>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <div className="text-xs text-slate-500">
                    Total a registrar agora:{' '}
                    <strong className="font-mono text-sm text-slate-900 dark:text-white">
                      {formatBRL(totalInformadoLines)}
                    </strong>
                  </div>
                  <button
                    disabled={!openCaixa || busy || (totalInformadoLines <= 0 && saldoRestante > 0)}
                    onClick={handleConfirmPayments}
                    className="cp-btn-primary bg-emerald-600 px-6 py-3 hover:bg-emerald-700"
                  >
                    <CheckCircle2 className="h-5 w-5" />
                    {busy
                      ? 'Processando...'
                      : totalInformadoLines >= saldoRestante - 0.01
                      ? `Quitar Comanda #${formatComandaNumber(selectedComanda.numero)} e Liberar Saída`
                      : 'Registrar Pagamento Parcial'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Shift Movements History */}
      {openCaixa && shiftStats && (
        <div className="cp-card p-4">
          <h3 className="text-sm font-extrabold">Conferência Parcial do Turno Atual</h3>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-6">
            {(Object.keys(FORMA_PAGAMENTO_LABELS) as FormaPagamento[]).map((k) => (
              <div key={k} className="rounded-xl bg-stone-50 p-3 dark:bg-slate-900">
                <p className="text-[11px] text-slate-500">{FORMA_PAGAMENTO_LABELS[k]}</p>
                <p className="font-mono text-sm font-extrabold">{formatBRL(shiftStats.byMethod[k])}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Open Shift Modal */}
      {openShiftModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl dark:bg-[#181B1F]">
            <h3 className="text-lg font-extrabold">Abrir Turno de Caixa</h3>
            <div className="mt-4 space-y-3">
              <div>
                <label className="cp-label">Fundo de Troco Inicial (R$)</label>
                <input
                  type="number"
                  step="0.01"
                  value={fundoInicial}
                  onChange={(e) => setFundoInicial(e.target.value)}
                  className="cp-input font-mono"
                />
              </div>
              <div>
                <label className="cp-label">Observações</label>
                <input
                  value={obsAbertura}
                  onChange={(e) => setObsAbertura(e.target.value)}
                  placeholder="Turno almoço / jantar"
                  className="cp-input"
                />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button onClick={() => setOpenShiftModal(false)} className="cp-btn-secondary">
                Cancelar
              </button>
              <button onClick={handleOpenShift} disabled={busy} className="cp-btn-primary">
                Confirmar Abertura
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Sangria / Suprimento Modal */}
      {movModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl dark:bg-[#181B1F]">
            <h3 className="text-lg font-extrabold capitalize">Registrar {movModal}</h3>
            <div className="mt-4 space-y-3">
              <div>
                <label className="cp-label">Valor (R$)</label>
                <input
                  type="number"
                  step="0.01"
                  value={movValor}
                  onChange={(e) => setMovValor(e.target.value)}
                  className="cp-input font-mono"
                />
              </div>
              <div>
                <label className="cp-label">Motivo</label>
                <input
                  value={movMotivo}
                  onChange={(e) => setMovMotivo(e.target.value)}
                  placeholder="Ex: Retirada para pagamento de fornecedor / Troco"
                  className="cp-input"
                />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button onClick={() => setMovModal(null)} className="cp-btn-secondary">
                Cancelar
              </button>
              <button onClick={handleMovimentacao} disabled={busy || !movValor} className="cp-btn-primary">
                Confirmar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Close Shift Reconciliation Modal */}
      {closeShiftModal && shiftStats && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl dark:bg-[#181B1F]">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold">Conferência e Fechamento de Caixa</h3>
              <button onClick={() => setCloseShiftModal(false)} className="rounded-lg p-1">
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Informe os valores conferidos por forma de pagamento para apurar divergências.
            </p>
            <div className="mt-4 space-y-2.5">
              {(Object.keys(FORMA_PAGAMENTO_LABELS) as FormaPagamento[]).map((k) => (
                <div key={k} className="grid grid-cols-3 items-center gap-3">
                  <span className="text-xs font-bold">{FORMA_PAGAMENTO_LABELS[k]}</span>
                  <span className="font-mono text-xs text-slate-500">
                    Sistema: {formatBRL(shiftStats.byMethod[k])}
                  </span>
                  <input
                    type="number"
                    step="0.01"
                    value={countedTotals[k]}
                    onChange={(e) => setCountedTotals({ ...countedTotals, [k]: e.target.value })}
                    className="cp-input py-1.5 font-mono text-xs"
                  />
                </div>
              ))}
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button onClick={() => setCloseShiftModal(false)} className="cp-btn-secondary">
                Cancelar
              </button>
              <button onClick={handleCloseShift} disabled={busy} className="cp-btn-danger">
                Encerrar Turno
              </button>
            </div>
          </div>
        </div>
      )}

      {/* QR Scanner no Caixa (para fechar conta ou conferir saída liberada) */}
      <QrComandaScannerModal
        open={qrScannerOpen}
        title="Ler QR Code da Comanda no Caixa"
        subtitle="Aponte para o cartão do cliente para carregar a conta ou conferir se a saída já está liberada"
        onClose={() => setQrScannerOpen(false)}
        onDetected={(numero) => {
          setQrScannerOpen(false);
          handleSelectByComandaNumber(numero);
        }}
      />
    </div>
  );
}
