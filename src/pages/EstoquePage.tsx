import React, { useMemo, useState } from 'react';
import {
  Package,
  AlertTriangle,
  Plus,
  ArrowUpDown,
  Truck,
  ShoppingCart,
  Receipt,
  CheckCircle2,
} from 'lucide-react';
import { useRestaurant } from '../context/RestaurantContext';
import { apiRequest } from '../lib/api';
import { EstoqueItem, formatBRL, formatDateTimeBR } from '../types/domain';

export function EstoquePage() {
  const {
    estoque,
    movimentacoesEstoque,
    fornecedores,
    compras,
    despesas,
    notify,
  } = useRestaurant();

  const [tab, setTab] = useState<'saldos' | 'movimentacoes' | 'compras' | 'fornecedores' | 'despesas'>('saldos');
  const [newItemModal, setNewItemModal] = useState(false);
  const [movTarget, setMovTarget] = useState<EstoqueItem | null>(null);
  const [compraModal, setCompraModal] = useState(false);
  const [fornModal, setFornModal] = useState(false);
  const [despModal, setDespModal] = useState(false);
  const [busy, setBusy] = useState(false);

  const [itemForm, setItemForm] = useState({ nome: '', tipo: 'ingrediente', unidade: 'un', quantidadeAtual: 0, estoqueMinimo: 10, custoUnitario: 0 });
  const [movForm, setMovForm] = useState({ tipo: 'entrada', quantidade: 10, custoUnitario: 0, motivo: '' });
  const [fornForm, setFornForm] = useState({ nome: '', cnpj: '', telefone: '', email: '' });
  const [compraForm, setCompraForm] = useState({ fornecedorId: '', notaFiscal: '', estoqueItemId: '', quantidade: 10, custoUnitario: 0 });
  const [despForm, setDespForm] = useState({ descricao: '', categoria: 'Operacional', valor: 0, dataVencimento: new Date().toISOString().slice(0, 10), pago: true });

  const lowStock = useMemo(
    () => estoque.filter((e) => e.quantidadeAtual <= e.estoqueMinimo),
    [estoque]
  );

  const exec = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      notify('error', 'Erro', err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Alerts Banner */}
      {lowStock.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-300 bg-amber-50 p-4 dark:border-amber-800 dark:bg-amber-950/30">
          <div className="flex items-center gap-2.5 text-sm font-bold text-amber-900 dark:text-amber-200">
            <AlertTriangle className="h-5 w-5 text-amber-600" />
            <span>
              {lowStock.length} insumo(s) abaixo ou no estoque mínimo:{' '}
              {lowStock.slice(0, 4).map((i) => i.nome).join(', ')}
            </span>
          </div>
          <button onClick={() => setCompraModal(true)} className="cp-btn-primary py-1.5 text-xs">
            Registrar Reposição
          </button>
        </div>
      )}

      {/* Tabs + Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {(
            [
              ['saldos', 'Estoque Atual', Package],
              ['movimentacoes', 'Movimentações', ArrowUpDown],
              ['compras', 'Compras & Entradas', ShoppingCart],
              ['fornecedores', 'Fornecedores', Truck],
              ['despesas', 'Despesas Operacionais', Receipt],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold ${
                tab === id
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                  : 'border border-stone-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>

        <div className="flex gap-2">
          {tab === 'saldos' && (
            <button onClick={() => setNewItemModal(true)} className="cp-btn-primary text-xs">
              <Plus className="h-4 w-4" /> Novo Insumo
            </button>
          )}
          {tab === 'compras' && (
            <button onClick={() => setCompraModal(true)} className="cp-btn-primary text-xs">
              <Plus className="h-4 w-4" /> Nova Compra
            </button>
          )}
          {tab === 'fornecedores' && (
            <button onClick={() => setFornModal(true)} className="cp-btn-primary text-xs">
              <Plus className="h-4 w-4" /> Novo Fornecedor
            </button>
          )}
          {tab === 'despesas' && (
            <button onClick={() => setDespModal(true)} className="cp-btn-primary text-xs">
              <Plus className="h-4 w-4" /> Nova Despesa
            </button>
          )}
        </div>
      </div>

      {/* Tab: Current Stock */}
      {tab === 'saldos' && (
        <div className="cp-card overflow-x-auto p-4">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-stone-200 text-slate-500 dark:border-slate-800">
                <th className="py-2.5 pr-3">Insumo / Bebida</th>
                <th className="py-2.5 pr-3">Tipo</th>
                <th className="py-2.5 pr-3">Saldo Atual</th>
                <th className="py-2.5 pr-3">Mínimo</th>
                <th className="py-2.5 pr-3">Custo Unit.</th>
                <th className="py-2.5 text-right">Movimentar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 dark:divide-slate-800">
              {estoque.map((item) => {
                const baixo = item.quantidadeAtual <= item.estoqueMinimo;
                return (
                  <tr key={item.id}>
                    <td className="py-3 pr-3 font-bold">{item.nome}</td>
                    <td className="py-3 pr-3 capitalize text-slate-500">{item.tipo}</td>
                    <td className="py-3 pr-3 font-mono font-extrabold">
                      <span className={baixo ? 'text-red-600' : 'text-emerald-700 dark:text-emerald-400'}>
                        {item.quantidadeAtual} {item.unidade}
                      </span>
                    </td>
                    <td className="py-3 pr-3 font-mono text-slate-500">
                      {item.estoqueMinimo} {item.unidade}
                    </td>
                    <td className="py-3 pr-3 font-mono">{formatBRL(item.custoUnitario)}</td>
                    <td className="py-3 text-right">
                      <button
                        onClick={() => {
                          setMovTarget(item);
                          setMovForm({ tipo: 'entrada', quantidade: 10, custoUnitario: item.custoUnitario, motivo: '' });
                        }}
                        className="cp-btn-secondary py-1 text-xs"
                      >
                        Entrada / Ajuste / Perda
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Tab: Ledger */}
      {tab === 'movimentacoes' && (
        <div className="cp-card overflow-x-auto p-4">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-stone-200 text-slate-500 dark:border-slate-800">
                <th className="py-2.5 pr-3">Data/Hora</th>
                <th className="py-2.5 pr-3">Insumo</th>
                <th className="py-2.5 pr-3">Tipo</th>
                <th className="py-2.5 pr-3">Quantidade</th>
                <th className="py-2.5 pr-3">Motivo / Rastreio</th>
                <th className="py-2.5">Responsável</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 dark:divide-slate-800">
              {movimentacoesEstoque.slice(0, 80).map((m) => (
                <tr key={m.id}>
                  <td className="py-2.5 pr-3 font-mono text-[11px]">{formatDateTimeBR(m.criadoEm)}</td>
                  <td className="py-2.5 pr-3 font-bold">{m.estoqueItemNome}</td>
                  <td className="py-2.5 pr-3">
                    <span className="rounded-md bg-stone-100 px-2 py-0.5 font-semibold uppercase dark:bg-slate-800">
                      {m.tipo}
                    </span>
                  </td>
                  <td
                    className={`py-2.5 pr-3 font-mono font-bold ${
                      m.quantidade >= 0 ? 'text-emerald-600' : 'text-red-600'
                    }`}
                  >
                    {m.quantidade > 0 ? `+${m.quantidade}` : m.quantidade}
                  </td>
                  <td className="py-2.5 pr-3 text-slate-600 dark:text-slate-400">{m.motivo}</td>
                  <td className="py-2.5">{m.usuarioNome}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Tab: Purchases */}
      {tab === 'compras' && (
        <div className="cp-card divide-y divide-stone-100 p-4 dark:divide-slate-800">
          {compras.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-400">Nenhuma compra registrada ainda.</p>
          ) : (
            compras.map((c) => (
              <div key={c.id} className="flex items-center justify-between py-3 text-xs">
                <div>
                  <p className="font-bold">
                    {c.fornecedorNome} {c.notaFiscal ? `· NF ${c.notaFiscal}` : ''}
                  </p>
                  <p className="text-slate-500">
                    {formatDateTimeBR(c.criadoEm)} · {c.itens.map((i) => `${i.quantidade}x ${i.estoqueItemNome}`).join(', ')}
                  </p>
                </div>
                <span className="font-mono text-sm font-extrabold">{formatBRL(c.total)}</span>
              </div>
            ))
          )}
        </div>
      )}

      {/* Tab: Suppliers */}
      {tab === 'fornecedores' && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {fornecedores.map((f) => (
            <div key={f.id} className="cp-card p-4 text-xs">
              <p className="text-sm font-extrabold">{f.nome}</p>
              <p className="mt-1 text-slate-500">CNPJ: {f.cnpj || '—'}</p>
              <p className="text-slate-500">Tel: {f.telefone || '—'}</p>
              <p className="text-slate-500">{f.email || ''}</p>
            </div>
          ))}
        </div>
      )}

      {/* Tab: Expenses */}
      {tab === 'despesas' && (
        <div className="cp-card overflow-x-auto p-4">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-stone-200 text-slate-500 dark:border-slate-800">
                <th className="py-2 pr-3">Descrição</th>
                <th className="py-2 pr-3">Categoria</th>
                <th className="py-2 pr-3">Vencimento</th>
                <th className="py-2 pr-3">Valor</th>
                <th className="py-2 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 dark:divide-slate-800">
              {despesas.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-400">
                    Nenhuma despesa cadastrada.
                  </td>
                </tr>
              ) : (
                despesas.map((d) => (
                  <tr key={d.id}>
                    <td className="py-3 pr-3 font-bold">{d.descricao}</td>
                    <td className="py-3 pr-3">{d.categoria}</td>
                    <td className="py-3 pr-3 font-mono">{d.dataVencimento}</td>
                    <td className="py-3 pr-3 font-mono font-bold text-red-600">{formatBRL(d.valor)}</td>
                    <td className="py-3 text-right">
                      <button
                        onClick={() =>
                          exec(async () => {
                            await apiRequest(`/api/despesas/${d.id}`, { method: 'PATCH', body: { pago: !d.pago } });
                          })
                        }
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-bold ${
                          d.pago ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        <CheckCircle2 className="h-3 w-3" />
                        {d.pago ? 'Pago' : 'Pendente'}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Modals */}
      {newItemModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl dark:bg-[#181B1F]">
            <h3 className="text-lg font-extrabold">Novo Insumo / Produto de Estoque</h3>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="cp-label">Nome</label>
                <input value={itemForm.nome} onChange={(e) => setItemForm({ ...itemForm, nome: e.target.value })} className="cp-input" />
              </div>
              <div>
                <label className="cp-label">Tipo</label>
                <select value={itemForm.tipo} onChange={(e) => setItemForm({ ...itemForm, tipo: e.target.value })} className="cp-input">
                  <option value="ingrediente">Ingrediente</option>
                  <option value="bebida">Bebida</option>
                  <option value="insumo">Insumo</option>
                  <option value="revenda">Revenda</option>
                  <option value="embalagem">Embalagem</option>
                </select>
              </div>
              <div>
                <label className="cp-label">Unidade (un, g, ml, kg)</label>
                <input value={itemForm.unidade} onChange={(e) => setItemForm({ ...itemForm, unidade: e.target.value })} className="cp-input" />
              </div>
              <div>
                <label className="cp-label">Saldo Inicial</label>
                <input type="number" value={itemForm.quantidadeAtual} onChange={(e) => setItemForm({ ...itemForm, quantidadeAtual: Number(e.target.value) })} className="cp-input" />
              </div>
              <div>
                <label className="cp-label">Estoque Mínimo</label>
                <input type="number" value={itemForm.estoqueMinimo} onChange={(e) => setItemForm({ ...itemForm, estoqueMinimo: Number(e.target.value) })} className="cp-input" />
              </div>
              <div className="col-span-2">
                <label className="cp-label">Custo Unitário (R$)</label>
                <input type="number" step="0.01" value={itemForm.custoUnitario} onChange={(e) => setItemForm({ ...itemForm, custoUnitario: Number(e.target.value) })} className="cp-input" />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button onClick={() => setNewItemModal(false)} className="cp-btn-secondary">Cancelar</button>
              <button
                disabled={busy || !itemForm.nome}
                onClick={() =>
                  exec(async () => {
                    await apiRequest('/api/estoque', { method: 'POST', body: itemForm });
                    notify('success', 'Insumo cadastrado');
                    setNewItemModal(false);
                  })
                }
                className="cp-btn-primary"
              >
                Salvar
              </button>
            </div>
          </div>
        </div>
      )}

      {movTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl dark:bg-[#181B1F]">
            <h3 className="text-lg font-extrabold">Movimentar: {movTarget.nome}</h3>
            <p className="text-xs text-slate-500">Saldo atual: {movTarget.quantidadeAtual} {movTarget.unidade}</p>
            <div className="mt-4 space-y-3">
              <div>
                <label className="cp-label">Tipo de Movimentação</label>
                <select value={movForm.tipo} onChange={(e) => setMovForm({ ...movForm, tipo: e.target.value })} className="cp-input">
                  <option value="entrada">Entrada de Mercadoria</option>
                  <option value="saida_manual">Saída Manual</option>
                  <option value="perda">Perda</option>
                  <option value="desperdicio">Desperdício</option>
                  <option value="inventario">Inventário (Definir Saldo Exato)</option>
                  <option value="ajuste">Ajuste (+ ou -)</option>
                </select>
              </div>
              <div>
                <label className="cp-label">Quantidade ({movTarget.unidade})</label>
                <input type="number" step="0.01" value={movForm.quantidade} onChange={(e) => setMovForm({ ...movForm, quantidade: Number(e.target.value) })} className="cp-input font-mono" />
              </div>
              <div>
                <label className="cp-label">Motivo</label>
                <input value={movForm.motivo} onChange={(e) => setMovForm({ ...movForm, motivo: e.target.value })} placeholder="Ex: Contagem semanal / Validade vencida" className="cp-input" />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button onClick={() => setMovTarget(null)} className="cp-btn-secondary">Cancelar</button>
              <button
                disabled={busy}
                onClick={() =>
                  exec(async () => {
                    await apiRequest(`/api/estoque/${movTarget.id}/movimentacao`, { method: 'POST', body: movForm });
                    notify('success', 'Estoque atualizado');
                    setMovTarget(null);
                  })
                }
                className="cp-btn-primary"
              >
                Confirmar
              </button>
            </div>
          </div>
        </div>
      )}

      {compraModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl dark:bg-[#181B1F]">
            <h3 className="text-lg font-extrabold">Registrar Compra de Mercadoria</h3>
            <div className="mt-4 space-y-3">
              <div>
                <label className="cp-label">Fornecedor</label>
                <select value={compraForm.fornecedorId} onChange={(e) => setCompraForm({ ...compraForm, fornecedorId: e.target.value })} className="cp-input">
                  <option value="">Selecionar...</option>
                  {fornecedores.map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}
                </select>
              </div>
              <div>
                <label className="cp-label">Nota Fiscal</label>
                <input value={compraForm.notaFiscal} onChange={(e) => setCompraForm({ ...compraForm, notaFiscal: e.target.value })} className="cp-input" />
              </div>
              <div>
                <label className="cp-label">Insumo</label>
                <select value={compraForm.estoqueItemId} onChange={(e) => setCompraForm({ ...compraForm, estoqueItemId: e.target.value })} className="cp-input">
                  <option value="">Selecionar insumo...</option>
                  {estoque.map((es) => <option key={es.id} value={es.id}>{es.nome} ({es.unidade})</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="cp-label">Quantidade</label>
                  <input type="number" value={compraForm.quantidade} onChange={(e) => setCompraForm({ ...compraForm, quantidade: Number(e.target.value) })} className="cp-input" />
                </div>
                <div>
                  <label className="cp-label">Custo Unit. (R$)</label>
                  <input type="number" step="0.01" value={compraForm.custoUnitario} onChange={(e) => setCompraForm({ ...compraForm, custoUnitario: Number(e.target.value) })} className="cp-input" />
                </div>
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button onClick={() => setCompraModal(false)} className="cp-btn-secondary">Cancelar</button>
              <button
                disabled={busy || !compraForm.estoqueItemId}
                onClick={() =>
                  exec(async () => {
                    const forn = fornecedores.find((f) => f.id === compraForm.fornecedorId);
                    const est = estoque.find((e) => e.id === compraForm.estoqueItemId);
                    await apiRequest('/api/compras', {
                      method: 'POST',
                      body: {
                        fornecedorId: forn?.id || null,
                        fornecedorNome: forn?.nome || 'Fornecedor Avulso',
                        notaFiscal: compraForm.notaFiscal,
                        itens: [
                          {
                            estoqueItemId: compraForm.estoqueItemId,
                            estoqueItemNome: est?.nome || 'Item',
                            quantidade: compraForm.quantidade,
                            custoUnitario: compraForm.custoUnitario,
                          },
                        ],
                      },
                    });
                    notify('success', 'Compra registrada e estoque atualizado!');
                    setCompraModal(false);
                  })
                }
                className="cp-btn-primary"
              >
                Lançar Compra
              </button>
            </div>
          </div>
        </div>
      )}

      {fornModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl dark:bg-[#181B1F]">
            <h3 className="text-lg font-extrabold">Novo Fornecedor</h3>
            <div className="mt-4 space-y-3">
              <input value={fornForm.nome} onChange={(e) => setFornForm({ ...fornForm, nome: e.target.value })} placeholder="Razão Social / Nome" className="cp-input" />
              <input value={fornForm.cnpj} onChange={(e) => setFornForm({ ...fornForm, cnpj: e.target.value })} placeholder="CNPJ" className="cp-input" />
              <input value={fornForm.telefone} onChange={(e) => setFornForm({ ...fornForm, telefone: e.target.value })} placeholder="Telefone" className="cp-input" />
              <input value={fornForm.email} onChange={(e) => setFornForm({ ...fornForm, email: e.target.value })} placeholder="E-mail" className="cp-input" />
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button onClick={() => setFornModal(false)} className="cp-btn-secondary">Cancelar</button>
              <button
                disabled={busy || !fornForm.nome}
                onClick={() =>
                  exec(async () => {
                    await apiRequest('/api/fornecedores', { method: 'POST', body: fornForm });
                    notify('success', 'Fornecedor cadastrado');
                    setFornModal(false);
                  })
                }
                className="cp-btn-primary"
              >
                Salvar
              </button>
            </div>
          </div>
        </div>
      )}

      {despModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl dark:bg-[#181B1F]">
            <h3 className="text-lg font-extrabold">Nova Despesa Operacional</h3>
            <div className="mt-4 space-y-3">
              <input value={despForm.descricao} onChange={(e) => setDespForm({ ...despForm, descricao: e.target.value })} placeholder="Descrição (ex: Energia, Aluguel, Gás)" className="cp-input" />
              <input value={despForm.categoria} onChange={(e) => setDespForm({ ...despForm, categoria: e.target.value })} placeholder="Categoria" className="cp-input" />
              <input type="number" step="0.01" value={despForm.valor} onChange={(e) => setDespForm({ ...despForm, valor: Number(e.target.value) })} placeholder="Valor (R$)" className="cp-input" />
              <input type="date" value={despForm.dataVencimento} onChange={(e) => setDespForm({ ...despForm, dataVencimento: e.target.value })} className="cp-input" />
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button onClick={() => setDespModal(false)} className="cp-btn-secondary">Cancelar</button>
              <button
                disabled={busy || !despForm.descricao}
                onClick={() =>
                  exec(async () => {
                    await apiRequest('/api/despesas', { method: 'POST', body: despForm });
                    notify('success', 'Despesa registrada');
                    setDespModal(false);
                  })
                }
                className="cp-btn-primary"
              >
                Salvar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
