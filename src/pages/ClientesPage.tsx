import React, { useState } from 'react';
import { Users, Plus, Search, Star, Phone, Mail, CreditCard, Trash2 } from 'lucide-react';
import { useRestaurant } from '../context/RestaurantContext';
import { apiRequest } from '../lib/api';
import { cleanCpf, formatCpf, formatPhoneBR, isValidCpf } from '../lib/cpf';
import { formatBRL } from '../types/domain';

export function ClientesPage() {
  const { clientes, notify } = useRestaurant();
  const [search, setSearch] = useState('');
  const [modal, setModal] = useState(false);
  const [form, setForm] = useState({
    cpf: '',
    nome: '',
    telefone: '',
    email: '',
    dataNascimento: '',
    endereco: '',
    preferencias: '',
    observacoes: '',
  });
  const [busy, setBusy] = useState(false);

  const filtered = clientes.filter((c) => {
    const q = search.trim().toLowerCase();
    const qDigits = search.replace(/\D/g, '');
    if (!q) return true;
    if (c.nome.toLowerCase().includes(q)) return true;
    if ((c.telefone || '').toLowerCase().includes(q)) return true;
    if (qDigits && (c.cpf || '').includes(qDigits)) return true;
    return false;
  });

  const handleCpfInput = async (raw: string) => {
    const formatted = formatCpf(raw);
    setForm((prev) => ({ ...prev, cpf: formatted }));
    const digits = cleanCpf(formatted);
    if (digits.length === 11 && isValidCpf(digits)) {
      try {
        const res = await apiRequest<{ encontrado: boolean; nome?: string; telefone?: string }>(
          `/api/cpf/consultar?cpf=${encodeURIComponent(digits)}`
        );
        if (res.encontrado && res.nome) {
          setForm((prev) => ({
            ...prev,
            nome: prev.nome || res.nome || '',
            telefone: prev.telefone || (res.telefone ? formatPhoneBR(res.telefone) : ''),
          }));
        }
      } catch {
        // Ignora erro de consulta opcional
      }
    }
  };

  const removeCliente = async (id: string, nome: string) => {
    if (!window.confirm(`Remover o cliente "${nome}"?`)) return;
    try {
      await apiRequest(`/api/clientes/${id}`, { method: 'DELETE' });
      notify('success', 'Cliente removido');
    } catch (err) {
      notify('error', 'Erro ao remover cliente', err instanceof Error ? err.message : String(err));
    }
  };

  const save = async () => {
    if (!form.nome.trim() || busy) return;
    const cpfDigits = cleanCpf(form.cpf);
    if (cpfDigits && !isValidCpf(cpfDigits)) {
      notify('warning', 'CPF inválido', 'Verifique os 11 dígitos do CPF.');
      return;
    }
    if (!cpfDigits && !form.telefone.trim()) {
      notify('warning', 'Informe CPF ou Telefone', 'Cadastre ao menos o CPF ou o telefone do cliente.');
      return;
    }
    setBusy(true);
    try {
      await apiRequest('/api/clientes', {
        method: 'POST',
        body: { ...form, cpf: cpfDigits },
      });
      notify('success', 'Cliente cadastrado com sucesso');
      setModal(false);
      setForm({
        cpf: '',
        nome: '',
        telefone: '',
        email: '',
        dataNascimento: '',
        endereco: '',
        preferencias: '',
        observacoes: '',
      });
    } catch (err) {
      notify('error', 'Erro', err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-80">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar cliente, CPF ou telefone..."
            className="cp-input pl-9 text-xs"
          />
        </div>
        <button onClick={() => setModal(true)} className="cp-btn-primary text-xs">
          <Plus className="h-4 w-4" /> Novo Cliente
        </button>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {filtered.map((c) => {
          const ticket = c.totalPedidos > 0 ? c.totalGasto / c.totalPedidos : 0;
          return (
            <div key={c.id} className="cp-card p-4">
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="text-base font-extrabold">{c.nome}</h3>
                  {c.cpf && (
                    <p className="mt-0.5 flex items-center gap-1.5 font-mono text-xs text-slate-600 dark:text-slate-300">
                      <CreditCard className="h-3.5 w-3.5 text-brand-600" /> CPF {formatCpf(c.cpf)}
                    </p>
                  )}
                  {c.telefone && (
                    <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
                      <Phone className="h-3.5 w-3.5" /> {c.telefone}
                    </p>
                  )}
                  {c.email && (
                    <p className="flex items-center gap-1.5 text-xs text-slate-500">
                      <Mail className="h-3.5 w-3.5" /> {c.email}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800">
                    <Star className="h-3.5 w-3.5" /> {c.pontosFidelidade || 0} pts
                  </span>
                  <button
                    type="button"
                    onClick={() => removeCliente(c.id, c.nome)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                    title="Excluir cliente"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {c.preferencias && (
                <p className="mt-3 rounded-xl bg-stone-50 p-2.5 text-xs text-slate-600 dark:bg-slate-900 dark:text-slate-300">
                  Preferências: {c.preferencias}
                </p>
              )}

              <div className="mt-4 grid grid-cols-3 gap-2 border-t border-stone-200 pt-3 text-center text-xs dark:border-slate-800">
                <div>
                  <p className="text-[10px] text-slate-400">Pedidos</p>
                  <p className="font-mono font-bold">{c.totalPedidos || 0}</p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-400">Total Gasto</p>
                  <p className="font-mono font-bold">{formatBRL(c.totalGasto || 0)}</p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-400">Ticket Médio</p>
                  <p className="font-mono font-bold">{formatBRL(ticket)}</p>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {modal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl dark:bg-[#181B1F]">
            <h3 className="flex items-center gap-2 text-lg font-extrabold">
              <Users className="h-5 w-5 text-brand-600" /> Cadastrar Cliente
            </h3>
            <div className="mt-4 space-y-3">
              <div>
                <label className="cp-label">CPF (utilizado na Comanda Individual)</label>
                <input
                  value={form.cpf}
                  onChange={(e) => handleCpfInput(e.target.value)}
                  placeholder="000.000.000-00"
                  className="cp-input font-mono"
                />
              </div>
              <div>
                <label className="cp-label">Nome completo *</label>
                <input
                  value={form.nome}
                  onChange={(e) => setForm({ ...form, nome: e.target.value })}
                  placeholder="Nome completo"
                  className="cp-input"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="cp-label">Telefone (opcional)</label>
                  <input
                    value={form.telefone}
                    onChange={(e) => setForm({ ...form, telefone: formatPhoneBR(e.target.value) })}
                    placeholder="(11) 99999-9999"
                    className="cp-input"
                  />
                </div>
                <div>
                  <label className="cp-label">Data de Nascimento</label>
                  <input
                    type="date"
                    value={form.dataNascimento}
                    onChange={(e) => setForm({ ...form, dataNascimento: e.target.value })}
                    className="cp-input"
                  />
                </div>
              </div>
              <input
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="E-mail (opcional)"
                className="cp-input"
              />
              <input
                value={form.endereco}
                onChange={(e) => setForm({ ...form, endereco: e.target.value })}
                placeholder="Endereço para delivery (opcional)"
                className="cp-input"
              />
              <input
                value={form.preferencias}
                onChange={(e) => setForm({ ...form, preferencias: e.target.value })}
                placeholder="Preferências (ex: carne ao ponto, sem glúten)"
                className="cp-input"
              />
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button onClick={() => setModal(false)} className="cp-btn-secondary">
                Cancelar
              </button>
              <button disabled={busy} onClick={save} className="cp-btn-primary">
                Salvar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
