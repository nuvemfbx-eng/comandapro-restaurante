import React, { useEffect, useMemo, useState } from 'react';
import {
  ChefHat,
  Wine,
  Clock,
  Play,
  CheckCircle2,
  AlertTriangle,
  MessageSquare,
  Flame,
  Check,
} from 'lucide-react';
import { useRestaurant } from '../context/RestaurantContext';
import { apiRequest } from '../lib/api';
import { formatComandaNumber } from '../lib/cpf';
import { ItemPedido, StatusPreparo, elapsedMinutes, formatTimeBR } from '../types/domain';

interface KdsPageProps {
  mode: 'cozinha' | 'bar';
}

const COLUMNS: Array<{ key: StatusPreparo; title: string; next?: StatusPreparo; nextLabel?: string; accent: string }> = [
  { key: 'novo', title: '1. Novos Pedidos', next: 'preparando', nextLabel: 'Iniciar Preparo', accent: 'border-t-brand-600' },
  { key: 'preparando', title: '2. Em Preparação', next: 'finalizando', nextLabel: 'Finalizando', accent: 'border-t-blue-600' },
  { key: 'finalizando', title: '3. Aguard. Finalização', next: 'pronto', nextLabel: 'Marcar Pronto', accent: 'border-t-amber-500' },
  { key: 'pronto', title: '4. Prontos (Avisado)', next: 'entregue', nextLabel: 'Marcar Entregue', accent: 'border-t-emerald-600' },
  { key: 'entregue', title: '5. Entregues (Recentes)', accent: 'border-t-slate-400' },
];

export function KdsPage({ mode }: KdsPageProps) {
  const { itensPedido, setores, estabelecimento, notify } = useRestaurant();
  const [tick, setTick] = useState(0);
  const [selectedSetorId, setSelectedSetorId] = useState<string>(
    mode === 'bar' ? 'setor-bar' : 'todos_cozinha'
  );
  const [clarifyItem, setClarifyItem] = useState<ItemPedido | null>(null);
  const [clarifyText, setClarifyText] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    setSelectedSetorId(mode === 'bar' ? 'setor-bar' : 'todos_cozinha');
  }, [mode]);

  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 15000);
    return () => clearInterval(id);
  }, []);

  const filteredItens = useMemo(() => {
    return itensPedido.filter((item) => {
      if (item.statusPreparo === 'cancelado') return false;
      if (mode === 'bar') {
        return item.setorId === 'setor-bar';
      }
      if (selectedSetorId === 'todos_cozinha') {
        return item.setorId !== 'setor-bar';
      }
      return item.setorId === selectedSetorId;
    });
  }, [itensPedido, mode, selectedSetorId, tick]);

  const kdsDisabled =
    (mode === 'cozinha' && estabelecimento?.kdsCozinhaAtivo === false) ||
    (mode === 'bar' && estabelecimento?.kdsBarAtivo === false);

  if (kdsDisabled) {
    return (
      <div className="cp-card mx-auto max-w-xl p-6 text-center">
        <h2 className="text-lg font-bold text-stone-900 dark:text-white">
          Monitor {mode === 'bar' ? 'KDS Bar' : 'KDS Cozinha'} desativado
        </h2>
        <p className="mt-2 text-sm text-stone-600 dark:text-slate-400">
          O administrador desativou este monitor KDS nas Configurações. Os pedidos continuam sendo enviados normalmente para a fila de impressão (Impressoras &amp; Fila).
        </p>
      </div>
    );
  }

  const updateStatus = async (item: ItemPedido, statusPreparo: StatusPreparo) => {
    setBusyId(item.id);
    try {
      await apiRequest(`/api/itens-pedido/${item.id}/status`, {
        method: 'PATCH',
        body: { statusPreparo },
      });
      if (statusPreparo === 'pronto') {
        notify(
          'success',
          `Pronto: ${item.produtoNome}`,
          `Garçom ${item.garcomNome} (${
            item.mesaNumero !== 'AVULSA' ? `Mesa ${item.mesaNumero}` : 'Avulsa'
          }${item.comandaNumero ? ` · Comanda #${formatComandaNumber(item.comandaNumero)}` : ''}) notificado!`
        );
      }
    } catch (err) {
      notify('error', 'Erro ao atualizar status', err instanceof Error ? err.message : String(err));
    } finally {
      setBusyId(null);
    }
  };

  const toggleFalta = async (item: ItemPedido) => {
    setBusyId(item.id);
    try {
      await apiRequest(`/api/itens-pedido/${item.id}/status`, {
        method: 'PATCH',
        body: { faltaInsumo: !item.faltaInsumo },
      });
      notify('warning', item.faltaInsumo ? 'Alerta de falta removido' : 'Falta de produto informada ao garçom');
    } catch (err) {
      notify('error', 'Erro', err instanceof Error ? err.message : String(err));
    } finally {
      setBusyId(null);
    }
  };

  const sendClarification = async () => {
    if (!clarifyItem || !clarifyText.trim()) return;
    setBusyId(clarifyItem.id);
    try {
      await apiRequest(`/api/itens-pedido/${clarifyItem.id}/status`, {
        method: 'PATCH',
        body: { esclarecimento: clarifyText.trim() },
      });
      notify('info', 'Esclarecimento enviado ao celular do garçom');
      setClarifyItem(null);
      setClarifyText('');
    } catch (err) {
      notify('error', 'Erro', err instanceof Error ? err.message : String(err));
    } finally {
      setBusyId(null);
    }
  };

  const kitchenSectors = setores.filter((s) => s.id !== 'setor-bar' && s.id !== 'setor-caixa');
  const defaultDelay = estabelecimento?.alertaAtrasoPadraoMin || 15;

  return (
    <div className="space-y-4">
      {/* KDS Header */}
      <div className="cp-card flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex items-center gap-3">
          <div
            className={`flex h-11 w-11 items-center justify-center rounded-2xl text-white ${
              mode === 'bar' ? 'bg-sky-600' : 'bg-brand-600'
            }`}
          >
            {mode === 'bar' ? <Wine className="h-6 w-6" /> : <ChefHat className="h-6 w-6" />}
          </div>
          <div>
            <h2 className="text-lg font-extrabold">
              {mode === 'bar' ? 'Monitor KDS — Bar & Bebidas' : 'Monitor KDS — Cozinha & Produção'}
            </h2>
            <p className="text-xs text-slate-500">
              Pedidos recebidos em tempo real · Marcar como <strong>Pronto</strong> avisa o celular do garçom instantaneamente
            </p>
          </div>
        </div>

        {mode === 'cozinha' && (
          <div className="flex flex-wrap gap-1.5">
            <button
              onClick={() => setSelectedSetorId('todos_cozinha')}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold ${
                selectedSetorId === 'todos_cozinha'
                  ? 'bg-brand-600 text-white'
                  : 'bg-stone-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              Toda a Cozinha
            </button>
            {kitchenSectors.map((s) => (
              <button
                key={s.id}
                onClick={() => setSelectedSetorId(s.id)}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold ${
                  selectedSetorId === s.id
                    ? 'bg-brand-600 text-white'
                    : 'bg-stone-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {s.nome}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* 5 Kanban Columns */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5">
        {COLUMNS.map((col) => {
          const items = filteredItens
            .filter((i) => i.statusPreparo === col.key)
            .sort((a, b) => String(a.criadoEm).localeCompare(String(b.criadoEm)));
          const visible = col.key === 'entregue' ? items.slice(-12).reverse() : items;

          return (
            <div
              key={col.key}
              className={`cp-card flex min-h-[420px] flex-col border-t-4 ${col.accent}`}
            >
              <div className="flex items-center justify-between border-b border-stone-200 px-3.5 py-3 dark:border-slate-800">
                <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-700 dark:text-slate-200">
                  {col.title}
                </h3>
                <span className="rounded-full bg-stone-100 px-2 py-0.5 font-mono text-xs font-bold dark:bg-slate-800">
                  {items.length}
                </span>
              </div>

              <div className="flex-1 space-y-3 overflow-y-auto p-3">
                {visible.length === 0 ? (
                  <p className="py-10 text-center text-xs text-slate-400">Fila vazia</p>
                ) : (
                  visible.map((item) => {
                    const mins = elapsedMinutes(item.criadoEm);
                    const sla = item.tempoPreparoMin || defaultDelay;
                    const isDelayed =
                      col.key !== 'pronto' && col.key !== 'entregue' && mins >= sla;

                    return (
                      <div
                        key={item.id}
                        className={`rounded-xl border p-3 shadow-xs transition ${
                          isDelayed
                            ? 'border-red-400 bg-red-50/80 dark:border-red-700 dark:bg-red-950/35'
                            : item.faltaInsumo
                            ? 'border-amber-400 bg-amber-50/70 dark:border-amber-700 dark:bg-amber-950/30'
                            : 'border-stone-200 bg-stone-50/60 dark:border-slate-800 dark:bg-slate-900/60'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded-lg bg-slate-900 px-2 py-0.5 font-mono text-xs font-extrabold text-white dark:bg-white dark:text-slate-900">
                              {item.mesaNumero === 'AVULSA' ? 'Avulsa' : `Mesa ${item.mesaNumero}`}
                            </span>
                            {item.comandaNumero && (
                              <span className="rounded-md bg-slate-200 px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                                #{formatComandaNumber(item.comandaNumero)}
                              </span>
                            )}
                            <span className="rounded-md bg-brand-100 px-1.5 py-0.5 text-[10px] font-extrabold uppercase text-brand-700 dark:bg-brand-900/40 dark:text-brand-300">
                              {item.setorNome}
                            </span>
                          </div>
                          <span
                            className={`inline-flex items-center gap-1 font-mono text-xs font-bold ${
                              isDelayed ? 'text-red-600 dark:text-red-400' : 'text-slate-500'
                            }`}
                          >
                            {isDelayed && <Flame className="h-3.5 w-3.5" />}
                            <Clock className="h-3 w-3" /> {mins}m
                          </span>
                        </div>

                        {item.clienteNome && (
                          <p className="mt-1 truncate text-[11px] font-bold text-slate-600 dark:text-slate-300">
                            Cliente: {item.clienteNome}
                          </p>
                        )}

                        <p className="mt-1.5 text-sm font-extrabold text-slate-900 dark:text-white">
                          {item.quantidade}x {item.produtoNome}
                          {item.variacaoNome ? ` (${item.variacaoNome})` : ''}
                        </p>

                        {item.adicionais?.length > 0 && (
                          <p className="mt-1 text-xs font-medium text-slate-600 dark:text-slate-300">
                            + {item.adicionais.map((a) => a.nome).join(', ')}
                          </p>
                        )}
                        {item.observacoes && (
                          <p className="mt-1 rounded-lg bg-amber-100/80 px-2 py-1 text-xs font-bold text-amber-900 dark:bg-amber-900/40 dark:text-amber-200">
                            OBS: {item.observacoes}
                          </p>
                        )}

                        <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                          <span>Ped #{item.pedidoNumero} · {item.garcomNome}</span>
                          <span>{formatTimeBR(item.criadoEm)}</span>
                        </div>

                        {col.next && (
                          <div className="mt-3 space-y-1.5">
                            <button
                              disabled={busyId === item.id}
                              onClick={() => updateStatus(item, col.next!)}
                              className={`flex w-full items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-extrabold text-white transition active:scale-[0.98] ${
                                col.next === 'pronto'
                                  ? 'bg-emerald-600 hover:bg-emerald-700'
                                  : col.next === 'preparando'
                                  ? 'bg-blue-600 hover:bg-blue-700'
                                  : 'bg-slate-800 hover:bg-slate-900 dark:bg-brand-600'
                              }`}
                            >
                              {col.next === 'preparando' && <Play className="h-3.5 w-3.5" />}
                              {col.next === 'pronto' && <CheckCircle2 className="h-3.5 w-3.5" />}
                              {col.next === 'entregue' && <Check className="h-3.5 w-3.5" />}
                              {col.nextLabel}
                            </button>

                            {col.key !== 'pronto' && (
                              <div className="flex gap-1.5">
                                <button
                                  onClick={() => updateStatus(item, 'pronto')}
                                  disabled={busyId === item.id}
                                  className="flex-1 rounded-lg border border-emerald-300 py-1 text-[11px] font-bold text-emerald-700 hover:bg-emerald-50 dark:border-emerald-800 dark:text-emerald-300"
                                >
                                  Pronto Direto
                                </button>
                                <button
                                  onClick={() => toggleFalta(item)}
                                  title="Informar falta de produto"
                                  className={`rounded-lg border px-2 py-1 text-[11px] font-bold ${
                                    item.faltaInsumo
                                      ? 'border-amber-500 bg-amber-500 text-white'
                                      : 'border-stone-200 text-slate-600 hover:bg-stone-100 dark:border-slate-700 dark:text-slate-300'
                                  }`}
                                >
                                  <AlertTriangle className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  onClick={() => {
                                    setClarifyItem(item);
                                    setClarifyText(item.esclarecimento || '');
                                  }}
                                  title="Solicitar esclarecimento ao garçom"
                                  className="rounded-lg border border-stone-200 px-2 py-1 text-[11px] text-slate-600 hover:bg-stone-100 dark:border-slate-700 dark:text-slate-300"
                                >
                                  <MessageSquare className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Clarify modal */}
      {clarifyItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl dark:bg-[#181B1F]">
            <h3 className="text-base font-extrabold">
              Solicitar Esclarecimento — Mesa {clarifyItem.mesaNumero}
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Envia um alerta imediato para o celular de {clarifyItem.garcomNome} sobre{' '}
              <strong>{clarifyItem.produtoNome}</strong>.
            </p>
            <textarea
              rows={3}
              value={clarifyText}
              onChange={(e) => setClarifyText(e.target.value)}
              placeholder="Ex: Cliente deseja o molho picante ou tradicional?"
              className="cp-input mt-3"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button onClick={() => setClarifyItem(null)} className="cp-btn-secondary">
                Cancelar
              </button>
              <button onClick={sendClarification} className="cp-btn-primary">
                Enviar ao Garçom
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
