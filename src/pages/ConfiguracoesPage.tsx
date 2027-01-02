import React, { useEffect, useState } from 'react';
import { Save, Plus, RefreshCw, UserCheck } from 'lucide-react';
import { useRestaurant } from '../context/RestaurantContext';
import { apiRequest } from '../lib/api';

export function ConfiguracoesPage() {
  const { estabelecimento, setores, staffUser, notify } = useRestaurant();
  const isAdmin = staffUser?.cargo === 'ADMIN';
  const [form, setForm] = useState({
    nome: '',
    cnpj: '',
    endereco: '',
    telefone: '',
    horarioFuncionamento: '',
    taxaServicoPercentual: 10,
    taxaServicoPadraoAtiva: true,
    alertaAtrasoPadraoMin: 15,
    limiteDescontoGerentePercentual: 15,
    estornarEstoqueAoCancelarPreparando: false,
    permitirPedidoClienteQr: false,
    kdsCozinhaAtivo: true,
    kdsBarAtivo: true,
  });
  const [novoSetor, setNovoSetor] = useState('');
  const [busy, setBusy] = useState(false);

  // Integração opcional de Bureau Externo de CPF (para 1ª visita na Comanda Individual)
  const [cpfApiUrl, setCpfApiUrl] = useState('');
  const [cpfApiHeader, setCpfApiHeader] = useState('Authorization');
  const [cpfApiToken, setCpfApiToken] = useState('');
  const [cpfHasSavedToken, setCpfHasSavedToken] = useState(false);
  const [savingCpfCfg, setSavingCpfCfg] = useState(false);

  useEffect(() => {
    if (estabelecimento) {
      setForm({
        nome: estabelecimento.nome || '',
        cnpj: estabelecimento.cnpj || '',
        endereco: estabelecimento.endereco || '',
        telefone: estabelecimento.telefone || '',
        horarioFuncionamento: estabelecimento.horarioFuncionamento || '',
        taxaServicoPercentual: estabelecimento.taxaServicoPercentual ?? 10,
        taxaServicoPadraoAtiva: Boolean(estabelecimento.taxaServicoPadraoAtiva),
        alertaAtrasoPadraoMin: estabelecimento.alertaAtrasoPadraoMin ?? 15,
        limiteDescontoGerentePercentual: estabelecimento.limiteDescontoGerentePercentual ?? 15,
        estornarEstoqueAoCancelarPreparando: Boolean(estabelecimento.estornarEstoqueAoCancelarPreparando),
        permitirPedidoClienteQr: Boolean(estabelecimento.permitirPedidoClienteQr),
        kdsCozinhaAtivo: estabelecimento.kdsCozinhaAtivo !== false,
        kdsBarAtivo: estabelecimento.kdsBarAtivo !== false,
      });
    }
  }, [estabelecimento]);

  useEffect(() => {
    apiRequest<{ apiUrl: string; apiTokenHeader: string; hasToken: boolean }>('/api/cpf/config')
      .then((cfg) => {
        setCpfApiUrl(cfg.apiUrl || '');
        setCpfApiHeader(cfg.apiTokenHeader || 'Authorization');
        setCpfHasSavedToken(Boolean(cfg.hasToken));
      })
      .catch(() => {});
  }, []);

  const save = async (extra: Record<string, unknown> = {}) => {
    setBusy(true);
    try {
      const payload: Record<string, unknown> = { ...form, ...extra };
      if (!isAdmin) {
        delete payload.kdsCozinhaAtivo;
        delete payload.kdsBarAtivo;
      }
      await apiRequest('/api/estabelecimento', { method: 'PATCH', body: payload });
      notify('success', 'Configurações salvas');
    } catch (err) {
      notify('error', 'Erro ao salvar', err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const saveCpfIntegration = async () => {
    setSavingCpfCfg(true);
    try {
      await apiRequest('/api/cpf/config', {
        method: 'PATCH',
        body: {
          apiUrl: cpfApiUrl.trim(),
          apiTokenHeader: cpfApiHeader.trim() || 'Authorization',
          apiToken: cpfApiToken.trim() ? cpfApiToken.trim() : '__KEEP__',
        },
      });
      if (cpfApiToken.trim()) {
        setCpfHasSavedToken(true);
        setCpfApiToken('');
      }
      notify('success', 'Integração de consulta de CPF atualizada!');
    } catch (err) {
      notify('error', 'Erro ao salvar API de CPF', err instanceof Error ? err.message : String(err));
    } finally {
      setSavingCpfCfg(false);
    }
  };

  const addSetor = async () => {
    if (!novoSetor.trim()) return;
    setBusy(true);
    try {
      await apiRequest('/api/setores', { method: 'POST', body: { nome: novoSetor.trim() } });
      notify('success', `Setor "${novoSetor}" criado`);
      setNovoSetor('');
    } catch (err) {
      notify('error', 'Erro', err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="cp-card p-6">
        <h2 className="text-lg font-extrabold">Dados do Restaurante & Regras Operacionais</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="cp-label">Nome do Restaurante</label>
            <input value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} className="cp-input" />
          </div>
          <div>
            <label className="cp-label">CNPJ</label>
            <input value={form.cnpj} onChange={(e) => setForm({ ...form, cnpj: e.target.value })} className="cp-input" />
          </div>
          <div>
            <label className="cp-label">Telefone</label>
            <input value={form.telefone} onChange={(e) => setForm({ ...form, telefone: e.target.value })} className="cp-input" />
          </div>
          <div className="sm:col-span-2">
            <label className="cp-label">Endereço</label>
            <input value={form.endereco} onChange={(e) => setForm({ ...form, endereco: e.target.value })} className="cp-input" />
          </div>
          <div className="sm:col-span-2">
            <label className="cp-label">Horário de Funcionamento</label>
            <input value={form.horarioFuncionamento} onChange={(e) => setForm({ ...form, horarioFuncionamento: e.target.value })} className="cp-input" />
          </div>
          <div>
            <label className="cp-label">Taxa de Serviço (%)</label>
            <input
              type="number"
              value={form.taxaServicoPercentual}
              onChange={(e) => setForm({ ...form, taxaServicoPercentual: Number(e.target.value) })}
              className="cp-input font-mono"
            />
          </div>
          <div>
            <label className="cp-label">Alerta de Atraso KDS (min)</label>
            <input
              type="number"
              value={form.alertaAtrasoPadraoMin}
              onChange={(e) => setForm({ ...form, alertaAtrasoPadraoMin: Number(e.target.value) })}
              className="cp-input font-mono"
            />
          </div>
          <div>
            <label className="cp-label">Limite Desconto Gerente (%)</label>
            <input
              type="number"
              value={form.limiteDescontoGerentePercentual}
              onChange={(e) => setForm({ ...form, limiteDescontoGerentePercentual: Number(e.target.value) })}
              className="cp-input font-mono"
            />
          </div>
        </div>

        <div className="mt-5 space-y-2.5 border-t border-stone-200 pt-4 text-sm dark:border-slate-800">
          <label className="flex items-center gap-2.5">
            <input
              type="checkbox"
              checked={form.taxaServicoPadraoAtiva}
              onChange={(e) => setForm({ ...form, taxaServicoPadraoAtiva: e.target.checked })}
            />
            <span>Sugerir taxa de serviço ativa ao abrir nova comanda (continua opcional no fechamento)</span>
          </label>
          <label className="flex items-center gap-2.5">
            <input
              type="checkbox"
              checked={form.estornarEstoqueAoCancelarPreparando}
              onChange={(e) => setForm({ ...form, estornarEstoqueAoCancelarPreparando: e.target.checked })}
            />
            <span>Estornar estoque também ao cancelar itens que já estavam em preparo</span>
          </label>
          <label className="flex items-center gap-2.5">
            <input
              type="checkbox"
              checked={form.permitirPedidoClienteQr}
              onChange={(e) => setForm({ ...form, permitirPedidoClienteQr: e.target.checked })}
            />
            <span>Habilitar pedido direto pelo cliente via Cardápio QR Code (independente do App do Garçom)</span>
          </label>
          <div className="mt-3 border-t border-stone-200 pt-3 dark:border-slate-800">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-stone-500 dark:text-slate-400">
              Monitores KDS (Cozinha e Bar) {!isAdmin && '· somente Administrador'}
            </p>
            <div className="space-y-2">
              <label className={`flex items-center gap-2.5 ${!isAdmin ? 'opacity-60' : ''}`}>
                <input
                  type="checkbox"
                  disabled={!isAdmin}
                  checked={form.kdsCozinhaAtivo}
                  onChange={(e) => setForm({ ...form, kdsCozinhaAtivo: e.target.checked })}
                />
                <span>Ativar Monitor KDS Cozinha (desmarque se a cozinha operar apenas com tickets impressos)</span>
              </label>
              <label className={`flex items-center gap-2.5 ${!isAdmin ? 'opacity-60' : ''}`}>
                <input
                  type="checkbox"
                  disabled={!isAdmin}
                  checked={form.kdsBarAtivo}
                  onChange={(e) => setForm({ ...form, kdsBarAtivo: e.target.checked })}
                />
                <span>Ativar Monitor KDS Bar (desmarque se o bar operar apenas com tickets impressos)</span>
              </label>
            </div>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap justify-between gap-3">
          <button onClick={() => save({ rotacionarTokenImpressao: true })} disabled={busy} className="cp-btn-secondary text-xs">
            <RefreshCw className="h-4 w-4" /> Rotacionar Token do Agente de Impressão
          </button>
          <button onClick={() => save()} disabled={busy} className="cp-btn-primary">
            <Save className="h-4 w-4" /> Salvar Configurações
          </button>
        </div>
      </div>

      {/* Consulta Automática de CPF (Comanda Individual) */}
      <div className="cp-card p-6">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400">
            <UserCheck className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-extrabold">
              Preenchimento Automático por CPF (Comanda Individual)
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Por padrão, ao digitar os 11 dígitos do CPF, o sistema já puxa automaticamente o nome e telefone da base própria do restaurante. Opcionalmente, conecte um provedor externo de consulta cadastral de CPF (ex.: Serpro, Hub do Desenvolvedor, CPF.CNPJ) para puxar o nome até mesmo na 1ª visita do cliente.
            </p>
          </div>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-12">
          <div className="sm:col-span-7">
            <label className="cp-label">URL do Endpoint de CPF (use {'{cpf}'} na rota)</label>
            <input
              type="url"
              value={cpfApiUrl}
              onChange={(e) => setCpfApiUrl(e.target.value)}
              placeholder="Ex: https://api.provedor.com.br/v1/cpf/{cpf}"
              className="cp-input font-mono text-xs"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="cp-label">Header</label>
            <input
              value={cpfApiHeader}
              onChange={(e) => setCpfApiHeader(e.target.value)}
              placeholder="Authorization"
              className="cp-input font-mono text-xs"
            />
          </div>
          <div className="sm:col-span-3">
            <label className="cp-label">
              Token / Chave {cpfHasSavedToken ? '(já salvo)' : '(opcional)'}
            </label>
            <input
              type="password"
              value={cpfApiToken}
              onChange={(e) => setCpfApiToken(e.target.value)}
              placeholder={cpfHasSavedToken ? '••••••••••••' : 'Bearer ...'}
              className="cp-input font-mono text-xs"
            />
          </div>
        </div>

        <div className="mt-4 flex justify-end">
          <button
            type="button"
            onClick={saveCpfIntegration}
            disabled={savingCpfCfg}
            className="cp-btn-secondary text-xs"
          >
            <Save className="h-4 w-4" />
            {savingCpfCfg ? 'Salvando...' : 'Salvar Integração de CPF'}
          </button>
        </div>
      </div>

      {/* Production Sectors */}
      <div className="cp-card p-6">
        <h3 className="text-base font-extrabold">Setores de Produção & Roteamento</h3>
        <div className="mt-3 flex flex-wrap gap-2">
          {setores.map((s) => (
            <span
              key={s.id}
              className="rounded-xl border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs font-bold dark:border-slate-700 dark:bg-slate-800"
            >
              {s.nome} ({s.codigo})
            </span>
          ))}
        </div>
        <div className="mt-4 flex gap-2">
          <input
            value={novoSetor}
            onChange={(e) => setNovoSetor(e.target.value)}
            placeholder="Novo setor (ex: Pizzaria, Sushi Bar, Cafeteria)"
            className="cp-input"
          />
          <button onClick={addSetor} disabled={busy || !novoSetor.trim()} className="cp-btn-primary shrink-0">
            <Plus className="h-4 w-4" /> Adicionar Setor
          </button>
        </div>
      </div>
    </div>
  );
}
