import React, { useState } from 'react';
import { UserPlus, Shield, History, Edit3, X, Sparkles, Eye, EyeOff, KeyRound, Copy, Check, UserX, UserCheck, Trash2 } from 'lucide-react';
import { useRestaurant } from '../context/RestaurantContext';
import { apiRequest } from '../lib/api';
import { cleanCpf, formatCpf, isValidCpf } from '../lib/cpf';
import {
  CARGO_LABELS,
  Cargo,
  PERMISSAO_LABELS,
  PermissaoKey,
  PermissoesMap,
  Usuario,
  formatDateTimeBR,
} from '../types/domain';

const ALL_PERM_KEYS = Object.keys(PERMISSAO_LABELS) as PermissaoKey[];

function buildPermsMap(enabled: PermissaoKey[]): PermissoesMap {
  const set = new Set(enabled);
  return ALL_PERM_KEYS.reduce((acc, k) => {
    acc[k] = set.has(k);
    return acc;
  }, {} as PermissoesMap);
}

const CARGO_DEFAULT_MAP: Record<Cargo, PermissoesMap> = {
  ADMIN: buildPermsMap(ALL_PERM_KEYS),
  GERENTE: buildPermsMap([
    'dashboard_ver',
    'mesas_gerenciar',
    'mesas_ver_todas',
    'garcom_lancar_pedido',
    'pedido_cancelar_enviado',
    'kds_cozinha',
    'kds_bar',
    'caixa_operar',
    'caixa_desconto',
    'caixa_sangria',
    'cardapio_gerenciar',
    'estoque_gerenciar',
    'impressao_reimprimir',
    'relatorios_ver',
    'delivery_gerenciar',
    'clientes_gerenciar',
  ]),
  GARCOM: buildPermsMap(['garcom_lancar_pedido', 'mesas_ver_todas']),
  CAIXA: buildPermsMap(['caixa_operar', 'caixa_desconto', 'caixa_sangria']),
  COZINHA: buildPermsMap(['kds_cozinha']),
  BAR: buildPermsMap(['kds_bar']),
};

interface PermissionPreset {
  id: string;
  label: string;
  desc: string;
  cargo: Cargo;
  perms: PermissaoKey[];
}

const PERMISSION_PRESETS: PermissionPreset[] = [
  {
    id: 'garcom_comanda',
    label: 'Garçom · Somente App / Comanda',
    desc: 'Lança pedidos e lê QR de comandas sem acesso ao resto',
    cargo: 'GARCOM',
    perms: ['garcom_lancar_pedido'],
  },
  {
    id: 'garcom_mesas',
    label: 'Garçom · Comanda + Mapa de Mesas',
    desc: 'App do Garçom e visão das mesas do salão',
    cargo: 'GARCOM',
    perms: ['garcom_lancar_pedido', 'mesas_ver_todas'],
  },
  {
    id: 'comanda_digital_qr',
    label: 'Somente Cardápio / Comanda Digital',
    desc: 'Acesso apenas à área de Cardápio & Comanda Digital QR',
    cargo: 'GARCOM',
    perms: ['cardapio_gerenciar'],
  },
  {
    id: 'caixa_pdv',
    label: 'Caixa · Somente PDV / Caixa',
    desc: 'Abre/fecha caixa, recebe pagamentos, descontos e sangria',
    cargo: 'CAIXA',
    perms: ['caixa_operar', 'caixa_desconto', 'caixa_sangria'],
  },
  {
    id: 'kds_cozinha',
    label: 'Cozinha · Somente KDS Cozinha',
    desc: 'Acompanha apenas a fila de preparo da Cozinha',
    cargo: 'COZINHA',
    perms: ['kds_cozinha'],
  },
  {
    id: 'kds_bar',
    label: 'Bar · Somente KDS Bar',
    desc: 'Acompanha apenas a fila de bebidas do Bar',
    cargo: 'BAR',
    perms: ['kds_bar'],
  },
  {
    id: 'admin_master',
    label: 'Master / Admin (Total)',
    desc: 'Acesso completo a todas as áreas e cadastros',
    cargo: 'ADMIN',
    perms: ALL_PERM_KEYS,
  },
];

const SCREEN_PREVIEW_RULES: Array<{ label: string; perm: PermissaoKey }> = [
  { label: 'App do Garçom', perm: 'garcom_lancar_pedido' },
  { label: 'Mapa de Mesas', perm: 'mesas_ver_todas' },
  { label: 'Caixa / PDV', perm: 'caixa_operar' },
  { label: 'Delivery', perm: 'delivery_gerenciar' },
  { label: 'KDS Cozinha', perm: 'kds_cozinha' },
  { label: 'KDS Bar', perm: 'kds_bar' },
  { label: 'Impressoras', perm: 'impressoras_gerenciar' },
  { label: 'Painel', perm: 'dashboard_ver' },
  { label: 'Cardápio & Digital QR', perm: 'cardapio_gerenciar' },
  { label: 'Estoque', perm: 'estoque_gerenciar' },
  { label: 'Fluxo de Caixa & Relatórios', perm: 'relatorios_ver' },
  { label: 'Clientes', perm: 'clientes_gerenciar' },
  { label: 'Equipe & Auditoria', perm: 'usuarios_gerenciar' },
  { label: 'Configurações', perm: 'configuracoes_gerenciar' },
];

function getAllowedScreenLabels(cargo?: Cargo, perms?: Partial<PermissoesMap>): string[] {
  if (cargo === 'ADMIN') return ['Acesso Total (Todas as telas)'];
  return SCREEN_PREVIEW_RULES.filter((r) => Boolean(perms?.[r.perm])).map((r) => r.label);
}

export function UsuariosPage() {
  const { usuarios, logsAuditoria, staffUser, notify } = useRestaurant();
  const isAdmin = staffUser?.cargo === 'ADMIN';
  const [tab, setTab] = useState<'equipe' | 'auditoria'>('equipe');
  const [editing, setEditing] = useState<(Partial<Usuario> & { senha?: string; novaSenha?: string }) | null>(null);
  const [busy, setBusy] = useState(false);
  const [revealedPasswords, setRevealedPasswords] = useState<Record<string, string | null>>({});
  const [loadingPwId, setLoadingPwId] = useState<string | null>(null);
  const [copiedPwId, setCopiedPwId] = useState<string | null>(null);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);

  const toggleActiveUser = async (u: Usuario) => {
    if (u.id === staffUser?.id) return;
    const actionLabel = u.ativo ? 'desativar' : 'reativar';
    if (u.ativo && !window.confirm(`Deseja desativar o acesso de "${u.nome}"? Ele não poderá mais entrar até ser reativado.`)) {
      return;
    }
    setActionBusyId(u.id);
    try {
      await apiRequest(`/api/users/${u.id}`, {
        method: 'PATCH',
        body: { ativo: !u.ativo },
      });
      notify('success', u.ativo ? 'Funcionário desativado' : 'Funcionário reativado');
    } catch (err) {
      notify('error', `Erro ao ${actionLabel}`, err instanceof Error ? err.message : String(err));
    } finally {
      setActionBusyId(null);
    }
  };

  const deleteUser = async (u: Usuario) => {
    if (u.id === staffUser?.id) return;
    if (
      !window.confirm(
        `Excluir permanentemente o funcionário "${u.nome}"? Esta ação remove o cadastro e o acesso dele do sistema.`
      )
    ) {
      return;
    }
    setActionBusyId(u.id);
    try {
      await apiRequest(`/api/users/${u.id}`, { method: 'DELETE' });
      notify('success', 'Funcionário excluído');
    } catch (err) {
      notify('error', 'Erro ao excluir', err instanceof Error ? err.message : String(err));
    } finally {
      setActionBusyId(null);
    }
  };

  const toggleViewPassword = async (userId: string) => {
    if (!isAdmin) return;
    if (userId in revealedPasswords) {
      setRevealedPasswords((prev) => {
        const next = { ...prev };
        delete next[userId];
        return next;
      });
      return;
    }
    setLoadingPwId(userId);
    try {
      const res = await apiRequest<{ hasPassword: boolean; password: string | null }>(`/api/users/${userId}/password`);
      setRevealedPasswords((prev) => ({
        ...prev,
        [userId]: res.hasPassword ? res.password : null,
      }));
    } catch (err) {
      notify('error', 'Erro ao consultar senha', err instanceof Error ? err.message : String(err));
    } finally {
      setLoadingPwId(null);
    }
  };

  const openNew = () => {
    setEditing({
      nome: '',
      email: '',
      cpf: '',
      senha: '',
      cargo: 'GARCOM',
      ativo: true,
      permissoes: { ...CARGO_DEFAULT_MAP.GARCOM },
    });
  };

  const applyPreset = (preset: PermissionPreset) => {
    if (!editing) return;
    setEditing({
      ...editing,
      cargo: preset.cargo,
      permissoes: buildPermsMap(preset.perms),
    });
  };

  const handleCargoChange = (newCargo: Cargo) => {
    if (!editing) return;
    if (!editing.id) {
      // Ao cadastrar um novo usuário, preenche automaticamente as permissões padrão do cargo escolhido
      setEditing({
        ...editing,
        cargo: newCargo,
        permissoes: { ...CARGO_DEFAULT_MAP[newCargo] },
      });
    } else {
      setEditing({ ...editing, cargo: newCargo });
    }
  };

  const saveUser = async () => {
    if (busy || !editing) return;
    const cleanEmail = String(editing.email || '').trim().toLowerCase();
    const cpf11 = cleanCpf(editing.cpf || '');

    if (!editing.nome?.trim() || (!cleanEmail && !cpf11)) {
      notify('warning', 'Preencha o nome completo e ao menos o E-mail ou o CPF de acesso.');
      return;
    }
    if (cleanEmail && !cleanEmail.includes('@')) {
      notify('warning', 'Informe um e-mail válido.');
      return;
    }
    if (cpf11 && !isValidCpf(cpf11)) {
      notify('warning', 'CPF inválido. Confira os 11 dígitos informados.');
      return;
    }
    if (!editing.id && (!editing.senha || editing.senha.length < 6)) {
      notify('warning', 'Informe uma senha inicial com pelo menos 6 caracteres.');
      return;
    }
    setBusy(true);
    try {
      const payload = { ...editing, email: cleanEmail, cpf: cpf11 };
      if (editing.id) {
        await apiRequest(`/api/users/${editing.id}`, { method: 'PATCH', body: payload });
        notify('success', 'Funcionário e permissões atualizados');
      } else {
        await apiRequest('/api/users', { method: 'POST', body: payload });
        notify('success', 'Funcionário cadastrado!', 'Ele já pode entrar usando o e-mail ou CPF e a senha definidos.');
      }
      setEditing(null);
    } catch (err) {
      notify('error', 'Erro', err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const previewScreens = editing ? getAllowedScreenLabels(editing.cargo, editing.permissoes) : [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <button
            onClick={() => setTab('equipe')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold ${
              tab === 'equipe' ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'border border-stone-200 bg-white dark:border-slate-700 dark:bg-slate-800'
            }`}
          >
            <Shield className="h-4 w-4" /> Equipe & Permissões Individuais ({usuarios.length})
          </button>
          <button
            onClick={() => setTab('auditoria')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold ${
              tab === 'auditoria' ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'border border-stone-200 bg-white dark:border-slate-700 dark:bg-slate-800'
            }`}
          >
            <History className="h-4 w-4" /> Logs de Auditoria ({logsAuditoria.length})
          </button>
        </div>

        <button onClick={openNew} className="cp-btn-primary text-xs">
          <UserPlus className="h-4 w-4" /> Novo Funcionário
        </button>
      </div>

      {tab === 'equipe' ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {usuarios.map((u) => {
            const activePermsCount = ALL_PERM_KEYS.filter((k) => u.permissoes?.[k]).length;
            const userScreens = getAllowedScreenLabels(u.cargo, u.permissoes);
            return (
              <div key={u.id} className="cp-card flex flex-col justify-between p-4">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-extrabold">{u.nome}</h3>
                      {u.email && <p className="text-xs text-slate-500">{u.email}</p>}
                      {u.cpfMascarado && (
                        <p className="font-mono text-[11px] text-slate-500">CPF: {u.cpfMascarado}</p>
                      )}
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        u.ativo ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-700'
                      }`}
                    >
                      {u.ativo ? CARGO_LABELS[u.cargo] : 'Inativo'}
                    </span>
                  </div>

                  <div className="mt-3 text-xs text-slate-500">
                    <p>
                      Permissões ativas: <strong>{u.cargo === 'ADMIN' ? ALL_PERM_KEYS.length : activePermsCount} / {ALL_PERM_KEYS.length}</strong>
                    </p>
                    <p>Último acesso: {formatDateTimeBR(u.ultimoAcesso)}</p>
                    {u.primeiroAcesso && (
                      <p className="mt-1 inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                        <KeyRound className="h-3 w-3" /> 1º acesso pendente (troca de senha)
                      </p>
                    )}
                  </div>

                  <div className="mt-2.5 flex flex-wrap gap-1">
                    {userScreens.slice(0, 4).map((sc) => (
                      <span
                        key={sc}
                        className="rounded-lg bg-stone-100 px-2 py-0.5 text-[10px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                      >
                        {sc}
                      </span>
                    ))}
                    {userScreens.length > 4 && (
                      <span className="rounded-lg bg-stone-100 px-2 py-0.5 text-[10px] font-bold text-slate-500 dark:bg-slate-800">
                        +{userScreens.length - 4}
                      </span>
                    )}
                  </div>

                  {isAdmin && u.id in revealedPasswords && (
                    <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800/70">
                      <div className="min-w-0">
                        <span className="block text-[10px] font-bold uppercase text-slate-400">
                          Senha atual
                        </span>
                        <span className="block truncate font-mono font-bold text-slate-900 dark:text-white">
                          {revealedPasswords[u.id] || 'Não registrada (redefina ao editar)'}
                        </span>
                      </div>
                      {revealedPasswords[u.id] && (
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(revealedPasswords[u.id] || '');
                            setCopiedPwId(u.id);
                            setTimeout(() => setCopiedPwId(null), 1800);
                          }}
                          className="shrink-0 rounded-lg border border-stone-200 bg-white p-1.5 text-slate-600 hover:bg-stone-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                          title="Copiar senha"
                        >
                          {copiedPwId === u.id ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div className="mt-4 space-y-2">
                  <div className="flex gap-2">
                    <button
                      onClick={() =>
                        setEditing({
                          ...JSON.parse(JSON.stringify(u)),
                          cpf: u.cpf ? formatCpf(u.cpf) : '',
                        })
                      }
                      className="cp-btn-secondary flex-1 py-1.5 text-xs"
                      title="Editar nome, e-mail, CPF, senha, cargo e permissões"
                    >
                      <Edit3 className="h-3.5 w-3.5" /> Editar Cadastro
                    </button>
                    {isAdmin && (
                      <button
                        type="button"
                        disabled={loadingPwId === u.id}
                        onClick={() => toggleViewPassword(u.id)}
                        className="cp-btn-secondary shrink-0 px-3 py-1.5 text-xs"
                        title="Visualizar senha de acesso"
                      >
                        {u.id in revealedPasswords ? (
                          <EyeOff className="h-3.5 w-3.5" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" />
                        )}
                        {loadingPwId === u.id ? '...' : u.id in revealedPasswords ? 'Ocultar' : 'Senha'}
                      </button>
                    )}
                  </div>

                  {u.id !== staffUser?.id && (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={actionBusyId === u.id}
                        onClick={() => toggleActiveUser(u)}
                        className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                          u.ativo
                            ? 'border-amber-200 bg-amber-50/70 text-amber-800 hover:bg-amber-100 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300'
                            : 'border-emerald-200 bg-emerald-50/70 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300'
                        }`}
                      >
                        {u.ativo ? <UserX className="h-3.5 w-3.5" /> : <UserCheck className="h-3.5 w-3.5" />}
                        {u.ativo ? 'Desativar' : 'Reativar'}
                      </button>
                      {(u.cargo !== 'ADMIN' || isAdmin) && (
                        <button
                          type="button"
                          disabled={actionBusyId === u.id}
                          onClick={() => deleteUser(u)}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50/70 px-3 py-1.5 text-xs font-bold text-red-700 transition hover:bg-red-100 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300"
                          title="Excluir funcionário permanentemente"
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Excluir
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="cp-card overflow-x-auto p-4">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-stone-200 text-slate-500 dark:border-slate-800">
                <th className="py-2 pr-3">Data/Hora</th>
                <th className="py-2 pr-3">Usuário</th>
                <th className="py-2 pr-3">Ação</th>
                <th className="py-2 pr-3">Entidade</th>
                <th className="py-2">Detalhes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 dark:divide-slate-800">
              {logsAuditoria.map((l) => (
                <tr key={l.id}>
                  <td className="py-2 pr-3 font-mono text-[11px]">{formatDateTimeBR(l.criadoEm)}</td>
                  <td className="py-2 pr-3 font-bold">{l.usuarioNome}</td>
                  <td className="py-2 pr-3">
                    <span className="rounded bg-stone-100 px-1.5 py-0.5 font-mono text-[10px] font-bold dark:bg-slate-800">
                      {l.acao}
                    </span>
                  </td>
                  <td className="py-2 pr-3 text-slate-500">{l.entidade}</td>
                  <td className="py-2 text-slate-600 dark:text-slate-300">{l.detalhes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* User + Granular Permissions Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl dark:bg-[#181B1F]">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold">
                {editing.id ? `Editar Cadastro: ${editing.nome}` : 'Cadastrar Novo Funcionário'}
              </h3>
              <button onClick={() => setEditing(null)} className="rounded-lg p-1">
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="mt-1 text-xs text-slate-500">
              Informe <strong>E-mail</strong>, <strong>CPF</strong> ou ambos para que o funcionário entre no sistema.
            </p>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="cp-label">Nome Completo *</label>
                <input
                  value={editing.nome || ''}
                  onChange={(e) => setEditing({ ...editing, nome: e.target.value })}
                  placeholder="Ex: João Silva"
                  className="cp-input"
                />
              </div>
              <div>
                <label className="cp-label">E-mail de Acesso (ou deixe vazio se usar CPF)</label>
                <input
                  type="email"
                  value={editing.email || ''}
                  onChange={(e) => setEditing({ ...editing, email: e.target.value })}
                  placeholder="garcom@restaurante.com.br"
                  className="cp-input"
                />
              </div>
              <div>
                <label className="cp-label">CPF de Acesso (ou deixe vazio se usar E-mail)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={editing.cpf || ''}
                  onChange={(e) => setEditing({ ...editing, cpf: formatCpf(e.target.value) })}
                  placeholder="000.000.000-00"
                  className="cp-input font-mono"
                />
              </div>
              <div>
                <label className="cp-label">
                  {editing.id ? 'Nova Senha (deixe em branco para manter)' : 'Senha Inicial (mín. 6 caracteres) *'}
                </label>
                <input
                  type="password"
                  value={editing.id ? editing.novaSenha || '' : editing.senha || ''}
                  onChange={(e) =>
                    setEditing(
                      editing.id
                        ? { ...editing, novaSenha: e.target.value }
                        : { ...editing, senha: e.target.value }
                    )
                  }
                  placeholder={editing.id ? 'Opcional — redefinir senha' : 'Mínimo 6 caracteres'}
                  className="cp-input"
                />
              </div>
              <div>
                <label className="cp-label">Cargo Base</label>
                <select
                  value={editing.cargo || 'GARCOM'}
                  onChange={(e) => handleCargoChange(e.target.value as Cargo)}
                  className="cp-input"
                >
                  {(Object.keys(CARGO_LABELS) as Cargo[]).map((c) => (
                    <option key={c} value={c}>
                      {CARGO_LABELS[c]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-end">
                <label className="flex items-center gap-2 rounded-xl border border-stone-200 px-3.5 py-2.5 text-sm font-semibold dark:border-slate-700">
                  <input
                    type="checkbox"
                    checked={Boolean(editing.ativo)}
                    onChange={(e) => setEditing({ ...editing, ativo: e.target.checked })}
                  />
                  Funcionário Ativo
                </label>
              </div>
            </div>

            {/* Perfis Rápidos (1 clique) */}
            <div className="mt-5 border-t border-stone-200 pt-4 dark:border-slate-800">
              <p className="flex items-center gap-1.5 text-xs font-extrabold uppercase text-brand-700 dark:text-brand-400">
                <Sparkles className="h-3.5 w-3.5" />
                Modelos Prontos de Permissão (1 clique)
              </p>
              <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
                {PERMISSION_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyPreset(preset)}
                    className="rounded-xl border border-stone-200 bg-stone-50/70 p-2.5 text-left transition hover:border-brand-400 hover:bg-brand-50/40 dark:border-slate-800 dark:bg-slate-900/50 dark:hover:border-brand-700"
                  >
                    <p className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
                      {preset.label}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">{preset.desc}</p>
                  </button>
                ))}
              </div>
            </div>

            {/* Prévia das telas liberadas */}
            <div className="mt-4 rounded-2xl border border-sky-200 bg-sky-50/70 p-3 dark:border-sky-900/50 dark:bg-sky-950/20">
              <p className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase text-sky-900 dark:text-sky-300">
                <Eye className="h-3.5 w-3.5" />
                Telas que este login verá ao entrar:
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {previewScreens.length === 0 ? (
                  <span className="text-xs font-semibold text-rose-600">
                    Nenhuma tela selecionada — marque pelo menos 1 permissão abaixo.
                  </span>
                ) : (
                  previewScreens.map((sc) => (
                    <span
                      key={sc}
                      className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-sky-900 shadow-2xs ring-1 ring-sky-200 dark:bg-slate-900 dark:text-sky-200 dark:ring-sky-800"
                    >
                      {sc}
                    </span>
                  ))
                )}
              </div>
            </div>

            {/* Permissões individuais */}
            <div className="mt-4 border-t border-stone-200 pt-4 dark:border-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-extrabold uppercase text-slate-500">
                  Permissões Individuais (Personalize livremente)
                </p>
                {editing.cargo !== 'ADMIN' && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setEditing({ ...editing, permissoes: buildPermsMap([]) })}
                      className="rounded-lg border border-stone-200 px-2.5 py-1 text-[11px] font-bold text-slate-600 hover:bg-stone-100 dark:border-slate-700 dark:text-slate-300"
                    >
                      Limpar todas
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditing({ ...editing, permissoes: buildPermsMap(ALL_PERM_KEYS) })}
                      className="rounded-lg border border-stone-200 px-2.5 py-1 text-[11px] font-bold text-slate-600 hover:bg-stone-100 dark:border-slate-700 dark:text-slate-300"
                    >
                      Marcar todas
                    </button>
                  </div>
                )}
              </div>

              {editing.cargo === 'ADMIN' ? (
                <p className="mt-2 text-xs text-slate-500">
                  O cargo <strong>Administrador</strong> já possui acesso total automático a todas as permissões do sistema.
                </p>
              ) : (
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {ALL_PERM_KEYS.map((key) => (
                    <label
                      key={key}
                      className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-stone-200/80 p-2.5 text-xs hover:bg-stone-50 dark:border-slate-800 dark:hover:bg-slate-900"
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(editing.permissoes?.[key])}
                        onChange={(e) =>
                          setEditing({
                            ...editing,
                            permissoes: {
                              ...(editing.permissoes as PermissoesMap),
                              [key]: e.target.checked,
                            },
                          })
                        }
                      />
                      <span className="font-medium">{PERMISSAO_LABELS[key]}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>

            <div className="mt-6 flex justify-end gap-2">
              <button onClick={() => setEditing(null)} className="cp-btn-secondary">Cancelar</button>
              <button disabled={busy} onClick={saveUser} className="cp-btn-primary">
                {busy ? 'Salvando...' : 'Salvar Cadastro e Permissões'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
