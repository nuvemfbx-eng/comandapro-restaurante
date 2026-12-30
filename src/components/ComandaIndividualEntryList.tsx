import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  Hash,
  Loader2,
  Phone,
  Plus,
  QrCode,
  Sparkles,
  Trash2,
  UserCheck,
  AlertCircle,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import {
  cleanCpf,
  formatComandaNumber,
  formatCpf,
  formatPhoneBR,
  isValidCpf,
  parseComandaNumericCode,
} from '../lib/cpf';
import { Comanda } from '../types/domain';
import { QrComandaScannerModal } from './QrComandaScannerModal';

export interface ComandaIndividualDraft {
  uid: string;
  numero: string;
  cpf: string;
  nome: string;
  telefone: string;
  lookupStatus?: 'idle' | 'loading' | 'found' | 'new' | 'invalid';
  lookupOrigin?: string;
  preferencias?: string;
}

export function createEmptyComandaDraft(suggestedNumero = ''): ComandaIndividualDraft {
  return {
    uid: `cmd-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    numero: suggestedNumero,
    cpf: '',
    nome: '',
    telefone: '',
    lookupStatus: 'idle',
  };
}

export function suggestNextFreeComandaNumber(
  activeComandas: Comanda[],
  currentDrafts: ComandaIndividualDraft[] = [],
  startFrom = 1
): string {
  const used = new Set<number>();
  for (const c of activeComandas) {
    if (c.status === 'aberta' || c.status === 'aguardando_pagamento') {
      used.add(Number(c.numero));
    }
  }
  for (const d of currentDrafts) {
    const n = parseComandaNumericCode(d.numero);
    if (n) used.add(n);
  }
  let candidate = Math.max(1, startFrom);
  while (used.has(candidate) && candidate < 99999) {
    candidate++;
  }
  return String(candidate);
}

export function validateComandaDrafts(
  entries: ComandaIndividualDraft[],
  activeComandas: Comanda[],
  allowAttachAvulsa = true
): {
  ok: boolean;
  error?: string;
  payload?: Array<{ numero: number; cpf: string; nome: string; telefone: string }>;
} {
  if (!entries.length) {
    return { ok: false, error: 'Vincule pelo menos uma Comanda Individual.' };
  }

  const seenNums = new Set<number>();
  const payload: Array<{ numero: number; cpf: string; nome: string; telefone: string }> = [];

  for (let i = 0; i < entries.length; i++) {
    const row = entries[i];
    const label = entries.length > 1 ? ` (Comanda ${i + 1})` : '';
    const num = parseComandaNumericCode(row.numero);
    if (!num) {
      return {
        ok: false,
        error: `Informe o número ou escaneie o QR Code do cartão${label}.`,
      };
    }
    if (seenNums.has(num)) {
      return {
        ok: false,
        error: `O número de Comanda #${formatComandaNumber(num)} foi repetido mais de uma vez.`,
      };
    }
    seenNums.add(num);

    const existingOpen = activeComandas.find(
      (c) =>
        (c.status === 'aberta' || c.status === 'aguardando_pagamento') &&
        Number(c.numero) === num
    );

    if (existingOpen) {
      if (allowAttachAvulsa && !existingOpen.mesaId) {
        // Comanda avulsa aberta na portaria/balcão sendo anexada à mesa
        payload.push({
          numero: num,
          cpf: cleanCpf(row.cpf),
          nome: row.nome.trim() || existingOpen.clienteNome || 'Cliente',
          telefone: row.telefone.trim(),
        });
        continue;
      }
      return {
        ok: false,
        error: `A Comanda #${formatComandaNumber(num)} já está em uso${
          existingOpen.mesaNumero && existingOpen.mesaNumero !== 'AVULSA'
            ? ` na Mesa ${existingOpen.mesaNumero}`
            : ''
        } (${existingOpen.clienteNome || 'Em atendimento'}).`,
      };
    }

    const cpf11 = cleanCpf(row.cpf);
    if (!isValidCpf(cpf11)) {
      return {
        ok: false,
        error: `Informe um CPF válido de 11 dígitos para a Comanda #${formatComandaNumber(num)}.`,
      };
    }

    if (!row.nome.trim()) {
      return {
        ok: false,
        error: `Informe o nome do cliente para a Comanda #${formatComandaNumber(num)}.`,
      };
    }

    payload.push({
      numero: num,
      cpf: cpf11,
      nome: row.nome.trim(),
      telefone: row.telefone.trim(),
    });
  }

  return { ok: true, payload };
}

interface ComandaIndividualEntryListProps {
  entries: ComandaIndividualDraft[];
  onChange: (next: ComandaIndividualDraft[]) => void;
  activeComandas: Comanda[];
  allowMultiple?: boolean;
  allowAttachAvulsa?: boolean;
}

export function ComandaIndividualEntryList({
  entries,
  onChange,
  activeComandas,
  allowMultiple = true,
  allowAttachAvulsa = true,
}: ComandaIndividualEntryListProps) {
  const [scannerTargetUid, setScannerTargetUid] = useState<string | null>(null);
  const latestEntriesRef = useRef(entries);
  latestEntriesRef.current = entries;

  const updateRow = (uid: string, patch: Partial<ComandaIndividualDraft>) => {
    const next = latestEntriesRef.current.map((item) =>
      item.uid === uid ? { ...item, ...patch } : item
    );
    latestEntriesRef.current = next;
    onChange(next);
  };

  const triggerCpfLookup = async (uid: string, cpf11: string) => {
    try {
      const res = await apiRequest<{
        valido: boolean;
        encontrado: boolean;
        origem?: string | null;
        nome?: string;
        telefone?: string;
        preferencias?: string;
      }>(`/api/cpf/consultar?cpf=${encodeURIComponent(cpf11)}`);

      const currentRow = latestEntriesRef.current.find((r) => r.uid === uid);
      if (!currentRow || cleanCpf(currentRow.cpf) !== cpf11) return;

      if (res.encontrado && res.nome) {
        updateRow(uid, {
          lookupStatus: 'found',
          lookupOrigin: res.origem || 'cadastro_restaurante',
          nome: res.nome,
          telefone: currentRow.telefone || (res.telefone ? formatPhoneBR(res.telefone) : ''),
          preferencias: res.preferencias || '',
        });
      } else {
        updateRow(uid, {
          lookupStatus: 'new',
          lookupOrigin: undefined,
        });
      }
    } catch {
      updateRow(uid, { lookupStatus: 'new' });
    }
  };

  const handleCpfChange = (uid: string, rawVal: string) => {
    const formatted = formatCpf(rawVal);
    const digits = cleanCpf(formatted);

    if (digits.length < 11) {
      updateRow(uid, { cpf: formatted, lookupStatus: 'idle', lookupOrigin: undefined });
      return;
    }

    if (!isValidCpf(digits)) {
      updateRow(uid, { cpf: formatted, lookupStatus: 'invalid', lookupOrigin: undefined });
      return;
    }

    updateRow(uid, { cpf: formatted, lookupStatus: 'loading' });
    triggerCpfLookup(uid, digits);
  };

  const handleNumeroChange = (uid: string, rawVal: string) => {
    const parsed = parseComandaNumericCode(rawVal);
    const cleanNum = parsed ? String(parsed) : rawVal.replace(/\D/g, '').slice(0, 6);

    // Verifica se já existe uma comanda avulsa aberta com este número
    const existingOpen = parsed
      ? activeComandas.find(
          (c) =>
            (c.status === 'aberta' || c.status === 'aguardando_pagamento') &&
            Number(c.numero) === parsed
        )
      : undefined;

    if (allowAttachAvulsa && existingOpen && !existingOpen.mesaId) {
      updateRow(uid, {
        numero: cleanNum,
        nome: existingOpen.clienteNome || '',
        telefone: existingOpen.clienteTelefone ? formatPhoneBR(existingOpen.clienteTelefone) : '',
      });
      return;
    }

    updateRow(uid, { numero: cleanNum });
  };

  const handleAddRow = () => {
    const nextNum = suggestNextFreeComandaNumber(activeComandas, entries);
    onChange([...entries, createEmptyComandaDraft(nextNum)]);
  };

  const handleRemoveRow = (uid: string) => {
    if (entries.length <= 1) return;
    onChange(entries.filter((e) => e.uid !== uid));
  };

  return (
    <div className="space-y-3">
      {entries.map((row, index) => {
        const parsedNum = parseComandaNumericCode(row.numero);
        const existingOpen = parsedNum
          ? activeComandas.find(
              (c) =>
                (c.status === 'aberta' || c.status === 'aguardando_pagamento') &&
                Number(c.numero) === parsedNum
            )
          : undefined;
        const isAvulsaAttach = Boolean(
          allowAttachAvulsa && existingOpen && !existingOpen.mesaId
        );
        const isConflict = Boolean(existingOpen && !isAvulsaAttach);

        return (
          <div
            key={row.uid}
            className="rounded-2xl border border-stone-200 bg-stone-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/50"
          >
            <div className="mb-2.5 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-brand-700 dark:text-brand-400">
                <Hash className="h-3.5 w-3.5" />
                Comanda Individual {entries.length > 1 ? `${index + 1}` : ''}
                {parsedNum ? ` · #${formatComandaNumber(parsedNum)}` : ''}
              </span>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const free = suggestNextFreeComandaNumber(activeComandas, entries);
                    handleNumeroChange(row.uid, free);
                  }}
                  className="rounded-lg bg-white px-2 py-1 text-[11px] font-bold text-slate-600 shadow-2xs ring-1 ring-stone-200 hover:bg-stone-100 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700"
                  title="Preencher com o próximo número de cartão livre"
                >
                  <Sparkles className="mr-1 inline h-3 w-3 text-amber-500" />
                  Nº livre
                </button>
                {entries.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleRemoveRow(row.uid)}
                    className="rounded-lg p-1 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                    title="Remover esta comanda"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Linha 1: Número da Comanda + Botão QR Code */}
            <div className="grid gap-2.5 sm:grid-cols-12">
              <div className="sm:col-span-5">
                <label className="cp-label">Nº da Comanda *</label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    inputMode="numeric"
                    value={row.numero}
                    onChange={(e) => handleNumeroChange(row.uid, e.target.value)}
                    placeholder="Ex: 101"
                    className={`cp-input font-extrabold ${
                      isConflict ? 'border-rose-500 ring-1 ring-rose-500' : ''
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setScannerTargetUid(row.uid)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:bg-slate-800 dark:bg-brand-600 dark:hover:bg-brand-500"
                    title="Ler QR Code do cartão da comanda"
                  >
                    <QrCode className="h-4 w-4" />
                    QR
                  </button>
                </div>
              </div>

              {/* CPF (Obrigatório, exceto quando anexando comanda avulsa já aberta) */}
              {!isAvulsaAttach && (
                <div className="sm:col-span-7">
                  <label className="cp-label">CPF do Cliente * (busca automática)</label>
                  <div className="relative">
                    <input
                      type="text"
                      inputMode="numeric"
                      value={row.cpf}
                      onChange={(e) => handleCpfChange(row.uid, e.target.value)}
                      placeholder="000.000.000-00"
                      className={`cp-input pr-8 font-mono ${
                        row.lookupStatus === 'invalid'
                          ? 'border-rose-500 ring-1 ring-rose-500'
                          : row.lookupStatus === 'found'
                          ? 'border-emerald-500 ring-1 ring-emerald-500'
                          : ''
                      }`}
                    />
                    {row.lookupStatus === 'loading' && (
                      <Loader2 className=" absolute top-1/2 right-2.5 h-4 w-4 -translate-y-1/2 animate-spin text-brand-600" />
                    )}
                    {row.lookupStatus === 'found' && (
                      <CheckCircle2 className="absolute top-1/2 right-2.5 h-4 w-4 -translate-y-1/2 text-emerald-600" />
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Avisos de Conflito, Comanda Avulsa ou Status do CPF */}
            {isConflict && existingOpen && (
              <p className="mt-2 flex items-center gap-1.5 rounded-xl bg-rose-50 px-2.5 py-1.5 text-[11px] font-bold text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                Comanda #{formatComandaNumber(existingOpen.numero)} já está aberta
                {existingOpen.mesaNumero !== 'AVULSA' ? ` na Mesa ${existingOpen.mesaNumero}` : ''} ({existingOpen.clienteNome}).
              </p>
            )}

            {isAvulsaAttach && existingOpen && (
              <p className="mt-2 flex items-center gap-1.5 rounded-xl bg-emerald-50 px-2.5 py-1.5 text-[11px] font-bold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                <UserCheck className="h-3.5 w-3.5 shrink-0" />
                Comanda Avulsa #{formatComandaNumber(existingOpen.numero)} de {existingOpen.clienteNome} encontrada — será vinculada a esta mesa!
              </p>
            )}

            {!isAvulsaAttach && row.lookupStatus === 'invalid' && (
              <p className="mt-1.5 text-[11px] font-bold text-rose-600 dark:text-rose-400">
                CPF inválido — verifique os 11 dígitos informados.
              </p>
            )}

            {!isAvulsaAttach && row.lookupStatus === 'found' && (
              <p className="mt-1.5 flex items-center gap-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                <UserCheck className="h-3.5 w-3.5" />
                Cadastro localizado pelo CPF ({row.lookupOrigin === 'api_cpf' ? 'Consulta CPF' : 'Cliente recorrente'})!
                {row.preferencias ? ` · Pref.: ${row.preferencias}` : ''}
              </p>
            )}

            {!isAvulsaAttach && row.lookupStatus === 'new' && (
              <p className="mt-1.5 text-[11px] font-semibold text-sky-700 dark:text-sky-400">
                CPF válido (1ª visita) — informe o nome abaixo para salvar automaticamente.
              </p>
            )}

            {/* Linha 2: Nome do Cliente + Telefone Opcional */}
            {!isAvulsaAttach && (
              <div className="mt-2.5 grid gap-2.5 sm:grid-cols-12">
                <div className="sm:col-span-7">
                  <label className="cp-label">Nome do Cliente *</label>
                  <input
                    type="text"
                    value={row.nome}
                    onChange={(e) => updateRow(row.uid, { nome: e.target.value })}
                    placeholder="Preenchido pelo CPF ou digite o nome"
                    className="cp-input"
                  />
                </div>
                <div className="sm:col-span-5">
                  <label className="cp-label">
                    <Phone className="mr-1 inline h-3 w-3 text-slate-400" />
                    Telefone (opcional)
                  </label>
                  <input
                    type="tel"
                    value={row.telefone}
                    onChange={(e) => updateRow(row.uid, { telefone: formatPhoneBR(e.target.value) })}
                    placeholder="(11) 99999-9999"
                    className="cp-input"
                  />
                </div>
              </div>
            )}
          </div>
        );
      })}

      {allowMultiple && (
        <button
          type="button"
          onClick={handleAddRow}
          className="cp-btn-secondary w-full border-dashed py-2.5 text-xs font-bold"
        >
          <Plus className="h-4 w-4 text-brand-600" />
          Vincular Mais Uma Comanda Individual nesta Mesa
        </button>
      )}

      <QrComandaScannerModal
        open={Boolean(scannerTargetUid)}
        title="Ler QR Code do Cartão de Comanda"
        subtitle="Aponte a câmera para o cartão físico da Comanda Individual entregue ao cliente"
        onClose={() => setScannerTargetUid(null)}
        onDetected={(numero) => {
          if (scannerTargetUid) {
            handleNumeroChange(scannerTargetUid, String(numero));
          }
          setScannerTargetUid(null);
        }}
      />
    </div>
  );
}
