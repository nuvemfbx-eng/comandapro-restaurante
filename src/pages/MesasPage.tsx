import React, { useMemo, useState } from 'react';
import {
  Plus,
  Users,
  Clock,
  ArrowRightLeft,
  GitMerge,
  Split,
  CalendarPlus,
  Receipt,
  Smartphone,
  Ban,
  CheckCircle2,
  UserPlus,
  X,
} from 'lucide-react';
import { useRestaurant } from '../context/RestaurantContext';
import { apiRequest } from '../lib/api';
import { formatComandaNumber } from '../lib/cpf';
import {
  ComandaIndividualDraft,
  ComandaIndividualEntryList,
  createEmptyComandaDraft,
  suggestNextFreeComandaNumber,
  validateComandaDrafts,
} from '../components/ComandaIndividualEntryList';
import {
  Comanda,
  Mesa,
  MesaStatus,
  formatBRL,
  formatDateTimeBR,
  formatDuration,
  formatTimeBR,
} from '../types/domain';

interface MesasPageProps {
  onOpenWaiterTable: (mesaId: string) => void;
  onGoToCashier: () => void;
}

const STATUS_META: Record<MesaStatus, { label: string; badge: string; card: string; dot: string }> = {
  disponivel: {
    label: 'Disponível',
    badge: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
    card: 'border-emerald-300 bg-emerald-50/60 dark:border-emerald-800/80 dark:bg-emerald-950/20',
    dot: 'bg-emerald-500',
  },
  ocupada: {
    label: 'Ocupada',
    badge: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300',
    card: 'border-red-300 bg-red-50/60 dark:border-red-800/80 dark:bg-red-950/20',
    dot: 'bg-red-500',
  },
  pedido_andamento: {
    label: 'Pedido em andamento',
    badge: 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300',
    card: 'border-blue-300 bg-blue-50/60 dark:border-blue-800/80 dark:bg-blue-950/20',
    dot: 'bg-blue-500',
  },
  aguardando_pagamento: {
    label: 'Aguardando pagamento',
    badge: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
    card: 'border-amber-300 bg-amber-50/60 dark:border-amber-800/80 dark:bg-amber-950/20',
    dot: 'bg-amber-500',
  },
  indisponivel: {
    label: 'Indisponível',
    badge: 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-400',
    card: 'border-slate-300 bg-slate-100/70 opacity-75 dark:border-slate-700 dark:bg-slate-900/50',
    dot: 'bg-slate-400',
  },
};

export function MesasPage({ onOpenWaiterTable, onGoToCashier }: MesasPageProps) {
  const { mesas, ambientes, comandas, pedidos, itensPedido, reservas, can, notify } = useRestaurant();

  const [selectedAmbId, setSelectedAmbId] = useState<string>('todos');
  const [activeMesaId, setActiveMesaId] = useState<string | null>(null);
  const [focusedComandaId, setFocusedComandaId] = useState<string | null>(null);
  const [newMesaModal, setNewMesaModal] = useState(false);
  const [newAmbModal, setNewAmbModal] = useState(false);
  const [reservaModal, setReservaModal] = useState(false);

  // Forms
  const [mesaForm, setMesaForm] = useState({ numero: '', nome: '', ambienteId: 'amb-salao', capacidade: 4 });
  const [ambNome, setAmbNome] = useState('');
  const [resForm, setResForm] = useState({
    mesaId: '',
    clienteNome: '',
    telefone: '',
    pessoas: 2,
    dataHora: '',
    observacoes: '',
  });

  // Operations inside active mesa modal
  const [pessoasAbrir, setPessoasAbrir] = useState(1);
  const [openDrafts, setOpenDrafts] = useState<ComandaIndividualDraft[]>([]);
  const [addingMoreComandas, setAddingMoreComandas] = useState(false);
  const [moreDrafts, setMoreDrafts] = useState<ComandaIndividualDraft[]>([]);

  const [destinoMesaId, setDestinoMesaId] = useState('');
  const [transferOnlyFocused, setTransferOnlyFocused] = useState(false);
  const [juntarMesaId, setJuntarMesaId] = useState('');
  const [splitItemIds, setSplitItemIds] = useState<string[]>([]);
  const [splitTargetComandaNum, setSplitTargetComandaNum] = useState('');
  const [busy, setBusy] = useState(false);

  const ambientesMap = useMemo(() => new Map(ambientes.map((a) => [a.id, a.nome])), [ambientes]);

  const openSalaoComandas = useMemo(
    () =>
      comandas
        .filter(
          (c) =>
            c.tipo === 'salao' &&
            (c.status === 'aberta' || c.status === 'aguardando_pagamento')
        )
        .sort((a, b) => Number(a.numero) - Number(b.numero)),
    [comandas]
  );

  const comandasByMesaMap = useMemo(() => {
    const map = new Map<string, Comanda[]>();
    for (const c of openSalaoComandas) {
      const ids = new Set<string>();
      if (c.mesaId) ids.add(c.mesaId);
      for (const mid of c.mesasVinculadas || []) ids.add(mid);
      for (const mid of ids) {
        const arr = map.get(mid) || [];
        arr.push(c);
        map.set(mid, arr);
      }
    }
    return map;
  }, [openSalaoComandas]);

  const filteredMesas = useMemo(() => {
    if (selectedAmbId === 'todos') return mesas;
    return mesas.filter((m) => m.ambienteId === selectedAmbId);
  }, [mesas, selectedAmbId]);

  const activeMesa = useMemo(
    () => (activeMesaId ? mesas.find((m) => m.id === activeMesaId) || null : null),
    [mesas, activeMesaId]
  );

  const activeMesaComandas = useMemo(
    () => (activeMesa ? comandasByMesaMap.get(activeMesa.id) || [] : []),
    [activeMesa, comandasByMesaMap]
  );

  const activeComanda = useMemo(() => {
    if (focusedComandaId) {
      const found = activeMesaComandas.find((c) => c.id === focusedComandaId);
      if (found) return found;
    }
    return activeMesaComandas[0] || null;
  }, [activeMesaComandas, focusedComandaId]);

  const activeItens = useMemo(
    () => (activeComanda ? itensPedido.filter((i) => i.comandaId === activeComanda.id) : []),
    [itensPedido, activeComanda]
  );

  const exec = async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      notify('error', 'Erro na operação', err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Legend */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(Object.keys(STATUS_META) as MesaStatus[]).map((st) => (
            <span
              key={st}
              className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-white px-3 py-1 text-xs font-semibold dark:border-slate-800 dark:bg-slate-900"
            >
              <span className={`h-2.5 w-2.5 rounded-full ${STATUS_META[st].dot}`} />
              {STATUS_META[st].label} ({mesas.filter((m) => m.status === st).length})
            </span>
          ))}
        </div>

        {can('mesas_gerenciar') && (
          <div className="flex flex-wrap gap-2">
            <button onClick={() => setReservaModal(true)} className="cp-btn-secondary text-xs">
              <CalendarPlus className="h-4 w-4" />
              Nova Reserva
            </button>
            <button onClick={() => setNewAmbModal(true)} className="cp-btn-secondary text-xs">
              <Plus className="h-4 w-4" />
              Ambiente
            </button>
            <button onClick={() => setNewMesaModal(true)} className="cp-btn-primary text-xs">
              <Plus className="h-4 w-4" />
              Nova Mesa
            </button>
          </div>
        )}
      </div>

      {/* Room Filter Tabs */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        <button
          onClick={() => setSelectedAmbId('todos')}
          className={`shrink-0 rounded-xl px-4 py-2 text-sm font-bold ${
            selectedAmbId === 'todos'
              ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
              : 'border border-stone-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
          }`}
        >
          Todos os Ambientes ({mesas.length})
        </button>
        {ambientes.map((a) => (
          <button
            key={a.id}
            onClick={() => setSelectedAmbId(a.id)}
            className={`shrink-0 rounded-xl px-4 py-2 text-sm font-bold ${
              selectedAmbId === a.id
                ? 'bg-brand-600 text-white'
                : 'border border-stone-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            {a.nome} ({mesas.filter((m) => m.ambienteId === a.id).length})
          </button>
        ))}
      </div>

      {/* Interactive Floor Plan Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {filteredMesas.map((mesa) => {
          const meta = STATUS_META[mesa.status] || STATUS_META.disponivel;
          const mesaComs = comandasByMesaMap.get(mesa.id) || [];
          const firstCom = mesaComs[0] || null;
          const totalMesa = mesaComs.reduce((acc, c) => acc + (c.total || 0), 0);
          const comIdsSet = new Set(mesaComs.map((c) => c.id));
          const numPedidos = comIdsSet.size
            ? pedidos.filter((p) => comIdsSet.has(p.comandaId)).length
            : 0;

          return (
            <button
              key={mesa.id}
              onClick={() => {
                setActiveMesaId(mesa.id);
                setFocusedComandaId(mesaComs[0]?.id || null);
                setAddingMoreComandas(false);
                if (mesa.status === 'disponivel' && mesaComs.length === 0) {
                  const nextNum = suggestNextFreeComandaNumber(openSalaoComandas);
                  setOpenDrafts([createEmptyComandaDraft(nextNum)]);
                  setPessoasAbrir(1);
                }
                setDestinoMesaId('');
                setTransferOnlyFocused(false);
                setJuntarMesaId('');
                setSplitItemIds([]);
                setSplitTargetComandaNum('');
              }}
              className={`flex flex-col justify-between rounded-2xl border-2 p-4 text-left shadow-xs transition hover:shadow-elevated ${meta.card}`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-2xl font-extrabold text-slate-900 dark:text-white">
                    {mesa.nome || `Mesa ${mesa.numero}`}
                  </span>
                  <p className="text-xs font-medium text-slate-500">
                    {ambientesMap.get(mesa.ambienteId) || 'Salão'} · {mesa.capacidade} lugares
                  </p>
                </div>
                <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${meta.badge}`}>
                  {meta.label}
                </span>
              </div>

              {firstCom ? (
                <div className="mt-4 space-y-2 border-t border-black/5 pt-3 dark:border-white/10">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-mono text-xs font-extrabold text-brand-700 dark:text-brand-300">
                      {mesaComs.length === 1
                        ? `Comanda #${formatComandaNumber(firstCom.numero)}`
                        : `${mesaComs.length} Comandas: ${mesaComs
                            .map((c) => `#${formatComandaNumber(c.numero)}`)
                            .join(', ')}`}
                    </span>
                    <span className="shrink-0 font-mono text-base font-extrabold text-slate-900 dark:text-white">
                      {formatBRL(totalMesa)}
                    </span>
                  </div>
                  <p className="truncate text-xs font-semibold text-slate-700 dark:text-slate-200">
                    {mesaComs
                      .map((c) => c.clienteNome || `#${formatComandaNumber(c.numero)}`)
                      .join(' · ')}
                  </p>
                  <div className="grid grid-cols-2 gap-1 text-[11px] text-slate-600 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3.5 w-3.5" /> {Math.max(mesa.pessoas || 0, mesaComs.length)} pessoas
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" /> {formatDuration(mesa.abertaEm || firstCom.abertaEm)}
                    </span>
                    <span className="truncate">Garçom: {mesa.garcomNome || firstCom.garcomNome}</span>
                    <span>
                      {numPedidos} pedido(s) · {formatTimeBR(mesa.abertaEm || firstCom.abertaEm)}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="mt-5 flex items-center justify-between text-xs text-slate-500">
                  <span>{mesa.status === 'indisponivel' ? 'Mesa bloqueada' : 'Clique para abrir com Comanda Individual'}</span>
                  <span className="font-mono font-bold">#{mesa.numero}</span>
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* Active Reservations */}
      {reservas.filter((r) => r.status === 'confirmada').length > 0 && (
        <div className="cp-card p-4">
          <h3 className="text-sm font-extrabold">Reservas Confirmadas</h3>
          <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {reservas
              .filter((r) => r.status === 'confirmada')
              .map((res) => (
                <div
                  key={res.id}
                  className="flex items-center justify-between rounded-xl border border-stone-200 p-3 text-xs dark:border-slate-800"
                >
                  <div>
                    <p className="font-bold">
                      Mesa {res.mesaNumero} — {res.clienteNome} ({res.pessoas}p)
                    </p>
                    <p className="text-slate-500">
                      {formatDateTimeBR(res.dataHora)} · {res.telefone}
                    </p>
                  </div>
                  {can('mesas_gerenciar') && (
                    <button
                      onClick={() =>
                        exec(async () => {
                          await apiRequest(`/api/reservas/${res.id}`, {
                            method: 'PATCH',
                            body: { status: 'chegou' },
                          });
                          notify('success', 'Reserva concluída');
                        })
                      }
                      className="rounded-lg bg-emerald-600 px-2.5 py-1 font-bold text-white"
                    >
                      Chegou
                    </button>
                  )}
                </div>
              ))}
          </div>
        </div>
      )}

      {/* Active Table Detail & Operations Modal */}
      {activeMesa && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl dark:bg-[#181B1F]">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-xl font-extrabold">{activeMesa.nome || `Mesa ${activeMesa.numero}`}</h3>
                <p className="text-xs text-slate-500">
                  {ambientesMap.get(activeMesa.ambienteId)} · Status:{' '}
                  <strong>{STATUS_META[activeMesa.status].label}</strong>
                  {activeMesaComandas.length > 0 && (
                    <>
                      {' '}
                      · Total da Mesa:{' '}
                      <strong className="font-mono text-slate-900 dark:text-white">
                        {formatBRL(activeMesaComandas.reduce((a, c) => a + (c.total || 0), 0))}
                      </strong>
                    </>
                  )}
                </p>
              </div>
              <button
                onClick={() => setActiveMesaId(null)}
                className="rounded-xl p-2 hover:bg-stone-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {!activeComanda ? (
              <div className="mt-5 space-y-4">
                {activeMesa.status === 'disponivel' && (
                  <div className="space-y-4 rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 dark:border-emerald-900/50 dark:bg-emerald-950/20">
                    <div>
                      <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
                        Abrir Mesa vinculando Comanda(s) Individual(is)
                      </h4>
                      <p className="text-xs text-slate-500">
                        Informe o número/QR Code de cada comanda, CPF (com preenchimento automático) e telefone opcional.
                      </p>
                    </div>

                    <ComandaIndividualEntryList
                      entries={openDrafts}
                      onChange={(next) => {
                        setOpenDrafts(next);
                        if (pessoasAbrir < next.length) setPessoasAbrir(next.length);
                      }}
                      activeComandas={openSalaoComandas}
                      allowMultiple
                      allowAttachAvulsa
                    />

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <div className="flex items-center gap-2">
                        <label className="text-xs font-bold text-slate-600 dark:text-slate-300">
                          Pessoas na mesa:
                        </label>
                        <input
                          type="number"
                          min={openDrafts.length}
                          max={30}
                          value={Math.max(pessoasAbrir, openDrafts.length)}
                          onChange={(e) => setPessoasAbrir(Number(e.target.value))}
                          className="cp-input w-20 py-1.5 font-mono font-bold"
                        />
                      </div>
                      <button
                        disabled={busy}
                        onClick={() => {
                          const validation = validateComandaDrafts(openDrafts, openSalaoComandas, true);
                          if (!validation.ok || !validation.payload) {
                            notify('warning', 'Verifique as comandas', validation.error);
                            return;
                          }
                          exec(async () => {
                            await apiRequest(`/api/mesas/${activeMesa.id}/abrir`, {
                              method: 'POST',
                              body: {
                                pessoas: Math.max(pessoasAbrir, validation.payload!.length),
                                comandas: validation.payload,
                              },
                            });
                            notify(
                              'success',
                              `Mesa ${activeMesa.numero} aberta com ${validation.payload!.length} comanda(s)!`
                            );
                            const id = activeMesa.id;
                            setActiveMesaId(null);
                            onOpenWaiterTable(id);
                          });
                        }}
                        className="cp-btn-primary"
                      >
                        Abrir Mesa e Lançar Pedido
                      </button>
                    </div>
                  </div>
                )}

                {can('mesas_gerenciar') && (
                  <button
                    disabled={busy}
                    onClick={() =>
                      exec(async () => {
                        const next = activeMesa.status === 'indisponivel' ? 'disponivel' : 'indisponivel';
                        await apiRequest(`/api/mesas/${activeMesa.id}`, {
                          method: 'PATCH',
                          body: { status: next },
                        });
                        notify('info', `Mesa marcada como ${next}`);
                        setActiveMesaId(null);
                      })
                    }
                    className="cp-btn-secondary w-full"
                  >
                    {activeMesa.status === 'indisponivel' ? (
                      <>
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" /> Liberar Mesa
                      </>
                    ) : (
                      <>
                        <Ban className="h-4 w-4 text-slate-500" /> Marcar Mesa como Indisponível
                      </>
                    )}
                  </button>
                )}
              </div>
            ) : (
              <div className="mt-5 space-y-5">
                {/* Seletor das Comandas Individuais desta Mesa */}
                <div className="rounded-2xl border border-stone-200 bg-stone-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/50">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                      Comandas Individuais na Mesa ({activeMesaComandas.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        if (!addingMoreComandas) {
                          const nextFree = suggestNextFreeComandaNumber(openSalaoComandas);
                          setMoreDrafts([createEmptyComandaDraft(nextFree)]);
                        }
                        setAddingMoreComandas((v) => !v);
                      }}
                      className="inline-flex items-center gap-1 rounded-xl bg-brand-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-brand-700"
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      {addingMoreComandas ? 'Fechar Cadastro' : '+ Vincular Nova Comanda'}
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {activeMesaComandas.map((com) => {
                      const selected = com.id === activeComanda.id;
                      return (
                        <button
                          key={com.id}
                          type="button"
                          onClick={() => {
                            setFocusedComandaId(com.id);
                            setSplitItemIds([]);
                          }}
                          className={`rounded-xl border px-3 py-2 text-left text-xs transition ${
                            selected
                              ? 'border-brand-600 bg-white font-bold text-brand-800 shadow-xs dark:bg-slate-800 dark:text-brand-200'
                              : 'border-stone-200 bg-white/70 text-slate-700 hover:bg-white dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300'
                          }`}
                        >
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono font-extrabold text-brand-600">
                              #{formatComandaNumber(com.numero)}
                            </span>
                            <span>{com.clienteNome || 'Cliente'}</span>
                          </div>
                          <div className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-500">
                            {com.clienteCpfMascarado && <span>{com.clienteCpfMascarado}</span>}
                            <span className="font-mono font-bold text-slate-900 dark:text-white">
                              {formatBRL(com.total)}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {addingMoreComandas && (
                    <div className="mt-3 space-y-3 border-t border-stone-200 pt-3 dark:border-slate-800">
                      <ComandaIndividualEntryList
                        entries={moreDrafts}
                        onChange={setMoreDrafts}
                        activeComandas={openSalaoComandas}
                        allowMultiple
                        allowAttachAvulsa
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setAddingMoreComandas(false)}
                          className="cp-btn-secondary py-1.5 text-xs"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            const validation = validateComandaDrafts(moreDrafts, openSalaoComandas, true);
                            if (!validation.ok || !validation.payload) {
                              notify('warning', 'Verifique os dados', validation.error);
                              return;
                            }
                            exec(async () => {
                              const resp = await apiRequest<{ comandasAdicionadas: Comanda[] }>(
                                `/api/mesas/${activeMesa.id}/vincular-comandas`,
                                {
                                  method: 'POST',
                                  body: { comandas: validation.payload },
                                }
                              );
                              notify(
                                'success',
                                `${resp.comandasAdicionadas?.length || 1} comanda(s) adicionada(s) à Mesa ${activeMesa.numero}!`
                              );
                              setAddingMoreComandas(false);
                              if (resp.comandasAdicionadas?.[0]) {
                                setFocusedComandaId(resp.comandasAdicionadas[0].id);
                              }
                            });
                          }}
                          className="cp-btn-primary py-1.5 text-xs"
                        >
                          Confirmar Vínculo
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Primary quick actions */}
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => {
                      const id = activeMesa.id;
                      setActiveMesaId(null);
                      onOpenWaiterTable(id);
                    }}
                    className="cp-btn-primary"
                  >
                    <Smartphone className="h-4 w-4" />
                    Lançar Novos Pedidos
                  </button>
                  <button
                    disabled={busy}
                    onClick={() =>
                      exec(async () => {
                        await apiRequest(`/api/comandas/${activeComanda.id}/solicitar-conta`, {
                          method: 'POST',
                          body: { imprimirPreConta: true },
                        });
                        notify(
                          'success',
                          `Pré-conta da Comanda #${formatComandaNumber(activeComanda.numero)} enviada ao Caixa`
                        );
                      })
                    }
                    className="cp-btn-secondary"
                  >
                    <Receipt className="h-4 w-4" />
                    Pré-conta #{formatComandaNumber(activeComanda.numero)}
                  </button>
                  {can('caixa_operar') && (
                    <button
                      onClick={() => {
                        setActiveMesaId(null);
                        onGoToCashier();
                      }}
                      className="cp-btn-secondary border-emerald-300 text-emerald-700 dark:text-emerald-300"
                    >
                      Ir para Fechamento no Caixa
                    </button>
                  )}
                </div>

                {/* Items consumed on the selected individual comanda */}
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <p className="text-xs font-bold uppercase text-slate-500">
                      Itens na Comanda #{formatComandaNumber(activeComanda.numero)} —{' '}
                      {activeComanda.clienteNome || 'Cliente'} ({activeItens.length})
                    </p>
                    <span className="font-mono text-base font-extrabold text-brand-600">
                      Total Comanda: {formatBRL(activeComanda.total)}
                    </span>
                  </div>
                  <div className="max-h-52 space-y-1.5 overflow-y-auto rounded-xl border border-stone-200 p-2.5 dark:border-slate-800">
                    {activeItens.length === 0 ? (
                      <p className="py-4 text-center text-xs text-slate-400">
                        Sem itens lançados nesta comanda individual ainda.
                      </p>
                    ) : (
                      activeItens.map((it) => (
                        <label
                          key={it.id}
                          className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-xs hover:bg-stone-50 dark:hover:bg-slate-800/50"
                        >
                          <span className="flex items-center gap-2">
                            {can('mesas_gerenciar') && it.statusPreparo !== 'cancelado' && (
                              <input
                                type="checkbox"
                                checked={splitItemIds.includes(it.id)}
                                onChange={(e) =>
                                  setSplitItemIds((prev) =>
                                    e.target.checked ? [...prev, it.id] : prev.filter((x) => x !== it.id)
                                  )
                                }
                              />
                            )}
                            <span
                              className={
                                it.statusPreparo === 'cancelado'
                                  ? 'text-red-500 line-through'
                                  : 'font-semibold'
                              }
                            >
                              {it.quantidade}x {it.produtoNome}
                            </span>
                            <span className="rounded bg-stone-100 px-1.5 py-0.5 text-[10px] text-slate-500 dark:bg-slate-800">
                              {it.statusPreparo}
                            </span>
                          </span>
                          <span className="font-mono font-bold">{formatBRL(it.totalItem)}</span>
                        </label>
                      ))
                    )}
                  </div>
                  {splitItemIds.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      <input
                        type="text"
                        inputMode="numeric"
                        value={splitTargetComandaNum}
                        onChange={(e) => setSplitTargetComandaNum(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="Nº comanda destino (opcional)"
                        className="cp-input w-52 py-1.5 text-xs font-bold"
                      />
                      <button
                        disabled={busy}
                        onClick={() =>
                          exec(async () => {
                            await apiRequest(`/api/comandas/${activeComanda.id}/dividir`, {
                              method: 'POST',
                              body: {
                                itemIds: splitItemIds,
                                destinoComandaNumero: splitTargetComandaNum || null,
                                clienteNome: `Divisão Mesa ${activeMesa.numero}`,
                              },
                            });
                            notify(
                              'success',
                              'Itens transferidos!',
                              `${splitItemIds.length} item(ns) movidos de comanda.`
                            );
                            setSplitItemIds([]);
                            setSplitTargetComandaNum('');
                          })
                        }
                        className="cp-btn-secondary flex-1 text-xs"
                      >
                        <Split className="h-4 w-4" />
                        Mover {splitItemIds.length} item(ns) p/ outra comanda
                      </button>
                    </div>
                  )}
                </div>

                {/* Transfer / Merge controls */}
                {can('mesas_gerenciar') && (
                  <div className="grid gap-3 border-t border-stone-200 pt-4 sm:grid-cols-2 dark:border-slate-800">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="cp-label mb-0">Transferir de Mesa</label>
                        {activeMesaComandas.length > 1 && (
                          <label className="flex items-center gap-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                            <input
                              type="checkbox"
                              checked={transferOnlyFocused}
                              onChange={(e) => setTransferOnlyFocused(e.target.checked)}
                            />
                            Só Comanda #{formatComandaNumber(activeComanda.numero)}
                          </label>
                        )}
                      </div>
                      <div className="flex gap-2">
                        <select
                          value={destinoMesaId}
                          onChange={(e) => setDestinoMesaId(e.target.value)}
                          className="cp-input text-xs"
                        >
                          <option value="">Selecionar mesa destino...</option>
                          {mesas
                            .filter((m) => m.id !== activeMesa.id && m.status !== 'indisponivel')
                            .map((m) => (
                              <option key={m.id} value={m.id}>
                                Mesa {m.numero} ({STATUS_META[m.status].label})
                              </option>
                            ))}
                        </select>
                        <button
                          disabled={!destinoMesaId || busy}
                          onClick={() =>
                            exec(async () => {
                              await apiRequest('/api/mesas/transferir', {
                                method: 'POST',
                                body: {
                                  origemMesaId: activeMesa.id,
                                  destinoMesaId,
                                  comandaId: transferOnlyFocused ? activeComanda.id : null,
                                },
                              });
                              notify('success', 'Transferência concluída com sucesso');
                              setActiveMesaId(null);
                            })
                          }
                          className="cp-btn-secondary shrink-0 px-3"
                          title="Transferir"
                        >
                          <ArrowRightLeft className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label className="cp-label">Juntar com outra mesa</label>
                      <div className="flex gap-2">
                        <select
                          value={juntarMesaId}
                          onChange={(e) => setJuntarMesaId(e.target.value)}
                          className="cp-input text-xs"
                        >
                          <option value="">Selecionar mesa...</option>
                          {mesas
                            .filter((m) => m.id !== activeMesa.id && m.status !== 'indisponivel')
                            .map((m) => (
                              <option key={m.id} value={m.id}>
                                Mesa {m.numero} ({STATUS_META[m.status].label})
                              </option>
                            ))}
                        </select>
                        <button
                          disabled={!juntarMesaId || busy}
                          onClick={() =>
                            exec(async () => {
                              await apiRequest('/api/mesas/juntar', {
                                method: 'POST',
                                body: { principalMesaId: activeMesa.id, secundariaMesaId: juntarMesaId },
                              });
                              notify('success', 'Mesas unidas com todas as comandas');
                              setActiveMesaId(null);
                            })
                          }
                          className="cp-btn-secondary shrink-0 px-3"
                          title="Juntar"
                        >
                          <GitMerge className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* New Mesa Modal */}
      {newMesaModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl dark:bg-[#181B1F]">
            <h3 className="text-lg font-extrabold">Cadastrar Nova Mesa</h3>
            <div className="mt-4 space-y-3">
              <div>
                <label className="cp-label">Número / Identificação</label>
                <input
                  value={mesaForm.numero}
                  onChange={(e) => setMesaForm({ ...mesaForm, numero: e.target.value })}
                  placeholder="Ex: 13"
                  className="cp-input"
                />
              </div>
              <div>
                <label className="cp-label">Nome (opcional)</label>
                <input
                  value={mesaForm.nome}
                  onChange={(e) => setMesaForm({ ...mesaForm, nome: e.target.value })}
                  placeholder="Ex: Mesa 13 - Janela"
                  className="cp-input"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="cp-label">Ambiente</label>
                  <select
                    value={mesaForm.ambienteId}
                    onChange={(e) => setMesaForm({ ...mesaForm, ambienteId: e.target.value })}
                    className="cp-input"
                  >
                    {ambientes.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.nome}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="cp-label">Capacidade</label>
                  <input
                    type="number"
                    min={1}
                    value={mesaForm.capacidade}
                    onChange={(e) => setMesaForm({ ...mesaForm, capacidade: Number(e.target.value) })}
                    className="cp-input"
                  />
                </div>
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button onClick={() => setNewMesaModal(false)} className="cp-btn-secondary">
                Cancelar
              </button>
              <button
                disabled={busy || !mesaForm.numero.trim()}
                onClick={() =>
                  exec(async () => {
                    await apiRequest('/api/mesas', { method: 'POST', body: mesaForm });
                    notify('success', `Mesa ${mesaForm.numero} cadastrada`);
                    setNewMesaModal(false);
                    setMesaForm({ numero: '', nome: '', ambienteId: ambientes[0]?.id || 'amb-salao', capacidade: 4 });
                  })
                }
                className="cp-btn-primary"
              >
                Salvar Mesa
              </button>
            </div>
          </div>
        </div>
      )}

      {/* New Room Modal */}
      {newAmbModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl dark:bg-[#181B1F]">
            <h3 className="text-lg font-extrabold">Novo Ambiente do Salão</h3>
            <div className="mt-4">
              <label className="cp-label">Nome do Ambiente</label>
              <input
                value={ambNome}
                onChange={(e) => setAmbNome(e.target.value)}
                placeholder="Ex: Deck Superior, Mezanino..."
                className="cp-input"
              />
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button onClick={() => setNewAmbModal(false)} className="cp-btn-secondary">
                Cancelar
              </button>
              <button
                disabled={busy || !ambNome.trim()}
                onClick={() =>
                  exec(async () => {
                    await apiRequest('/api/ambientes', { method: 'POST', body: { nome: ambNome } });
                    notify('success', 'Ambiente criado');
                    setAmbNome('');
                    setNewAmbModal(false);
                  })
                }
                className="cp-btn-primary"
              >
                Criar Ambiente
              </button>
            </div>
          </div>
        </div>
      )}

      {/* New Reservation Modal */}
      {reservaModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl dark:bg-[#181B1F]">
            <h3 className="text-lg font-extrabold">Reservar Mesa</h3>
            <div className="mt-4 space-y-3">
              <div>
                <label className="cp-label">Mesa</label>
                <select
                  value={resForm.mesaId}
                  onChange={(e) => setResForm({ ...resForm, mesaId: e.target.value })}
                  className="cp-input"
                >
                  <option value="">Escolha a mesa...</option>
                  {mesas.map((m) => (
                    <option key={m.id} value={m.id}>
                      Mesa {m.numero} ({ambientesMap.get(m.ambienteId)})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="cp-label">Cliente</label>
                  <input
                    value={resForm.clienteNome}
                    onChange={(e) => setResForm({ ...resForm, clienteNome: e.target.value })}
                    placeholder="Nome do cliente"
                    className="cp-input"
                  />
                </div>
                <div>
                  <label className="cp-label">Telefone</label>
                  <input
                    value={resForm.telefone}
                    onChange={(e) => setResForm({ ...resForm, telefone: e.target.value })}
                    placeholder="(11) 99999-9999"
                    className="cp-input"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="cp-label">Data e Hora</label>
                  <input
                    type="datetime-local"
                    value={resForm.dataHora}
                    onChange={(e) => setResForm({ ...resForm, dataHora: e.target.value })}
                    className="cp-input"
                  />
                </div>
                <div>
                  <label className="cp-label">Pessoas</label>
                  <input
                    type="number"
                    min={1}
                    value={resForm.pessoas}
                    onChange={(e) => setResForm({ ...resForm, pessoas: Number(e.target.value) })}
                    className="cp-input"
                  />
                </div>
              </div>
              <div>
                <label className="cp-label">Observações</label>
                <input
                  value={resForm.observacoes}
                  onChange={(e) => setResForm({ ...resForm, observacoes: e.target.value })}
                  placeholder="Aniversário, cadeira infantil..."
                  className="cp-input"
                />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button onClick={() => setReservaModal(false)} className="cp-btn-secondary">
                Cancelar
              </button>
              <button
                disabled={busy || !resForm.mesaId || !resForm.clienteNome || !resForm.dataHora}
                onClick={() =>
                  exec(async () => {
                    await apiRequest('/api/reservas', { method: 'POST', body: resForm });
                    notify('success', 'Reserva registrada');
                    setReservaModal(false);
                    setResForm({ mesaId: '', clienteNome: '', telefone: '', pessoas: 2, dataHora: '', observacoes: '' });
                  })
                }
                className="cp-btn-primary"
              >
                Confirmar Reserva
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
