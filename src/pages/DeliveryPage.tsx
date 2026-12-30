import React, { useMemo, useState } from 'react';
import { Bike, Plus, Phone, MapPin, Clock, PackageCheck, Send, X } from 'lucide-react';
import { useRestaurant } from '../context/RestaurantContext';
import { apiRequest, createIdempotencyKey } from '../lib/api';
import { Pedido, formatBRL, formatTimeBR } from '../types/domain';

const DELIVERY_STATUS_LABELS: Record<string, { label: string; cls: string }> = {
  recebido: { label: 'Recebido', cls: 'bg-slate-100 text-slate-700' },
  em_preparo: { label: 'Em Preparo', cls: 'bg-blue-100 text-blue-800' },
  saiu_entrega: { label: 'Saiu para Entrega', cls: 'bg-amber-100 text-amber-800' },
  pronto_retirada: { label: 'Pronto p/ Retirada', cls: 'bg-emerald-100 text-emerald-800' },
  entregue: { label: 'Entregue', cls: 'bg-emerald-600 text-white' },
  cancelado: { label: 'Cancelado', cls: 'bg-red-100 text-red-700' },
};

export function DeliveryPage() {
  const { pedidos, produtos, clientes, itensPedido, notify } = useRestaurant();

  const [newOrderModal, setNewOrderModal] = useState(false);
  const [tipo, setTipo] = useState<'delivery' | 'retirada'>('delivery');
  const [origem, setOrigem] = useState<'proprio' | 'telefone' | 'retirada'>('telefone');
  const [clienteNome, setClienteNome] = useState('');
  const [telefone, setTelefone] = useState('');
  const [endereco, setEndereco] = useState('');
  const [taxaEntrega, setTaxaEntrega] = useState(8);
  const [previsaoMin, setPrevisaoMin] = useState(40);
  const [selectedProdId, setSelectedProdId] = useState('');
  const [cart, setCart] = useState<Array<{ produtoId: string; nome: string; preco: number; quantidade: number }>>([]);
  const [busy, setBusy] = useState(false);

  const deliveryOrders = useMemo(
    () => pedidos.filter((p) => p.tipo === 'delivery' || p.tipo === 'retirada'),
    [pedidos]
  );

  const addProduct = () => {
    const prod = produtos.find((p) => p.id === selectedProdId);
    if (!prod || !prod.disponivel) return;
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.produtoId === prod.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantidade: next[idx].quantidade + 1 };
        return next;
      }
      return [...prev, { produtoId: prod.id, nome: prod.nome, preco: prod.preco, quantidade: 1 }];
    });
  };

  const handleSubmit = async () => {
    if (!clienteNome.trim() || cart.length === 0 || busy) return;
    setBusy(true);
    try {
      const resp = await apiRequest<{ pedido: Pedido }>('/api/pedidos', {
        method: 'POST',
        body: {
          idempotencyKey: createIdempotencyKey('del'),
          tipo,
          itens: cart.map((c) => ({ produtoId: c.produtoId, quantidade: c.quantidade })),
          delivery: {
            clienteNome: clienteNome.trim(),
            telefone: telefone.trim(),
            endereco: tipo === 'retirada' ? 'Retirada no balcão' : endereco.trim(),
            taxaEntrega: tipo === 'delivery' ? Number(taxaEntrega) || 0 : 0,
            previsaoMin: Number(previsaoMin) || 40,
            origem: tipo === 'retirada' ? 'retirada' : origem,
          },
        },
      });
      notify('success', `Pedido #${resp.pedido.numero} enviado para produção!`, 'Itens roteados automaticamente para Bar e Cozinha.');
      setNewOrderModal(false);
      setCart([]);
      setClienteNome('');
      setTelefone('');
      setEndereco('');
    } catch (err) {
      notify('error', 'Erro ao lançar pedido', err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const updateDelivery = async (pedidoId: string, patch: Record<string, unknown>) => {
    try {
      await apiRequest(`/api/pedidos/${pedidoId}/delivery`, {
        method: 'PATCH',
        body: patch,
      });
      notify('success', 'Status de entrega atualizado');
    } catch (err) {
      notify('error', 'Erro', err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold">Delivery Próprio, Telefone & Retirada</h2>
          <p className="text-xs text-slate-500">
            Todos os pedidos utilizam o mesmo roteamento automático para Bar, Cozinha e KDS. Arquitetura pronta para conectores futuros (iFood/marketplaces).
          </p>
        </div>
        <button onClick={() => setNewOrderModal(true)} className="cp-btn-primary text-xs">
          <Plus className="h-4 w-4" />
          Novo Pedido Delivery / Retirada
        </button>
      </div>

      {/* Orders List */}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {deliveryOrders.length === 0 ? (
          <div className="cp-card col-span-full p-10 text-center text-sm text-slate-400">
            Nenhum pedido de delivery ou retirada registrado ainda.
          </div>
        ) : (
          deliveryOrders.map((p) => {
            const del = p.delivery;
            const st = DELIVERY_STATUS_LABELS[del?.statusDelivery || 'recebido'] || DELIVERY_STATUS_LABELS.recebido;
            const items = itensPedido.filter((i) => i.pedidoId === p.id);
            return (
              <div key={p.id} className="cp-card flex flex-col justify-between p-4">
                <div>
                  <div className="flex items-start justify-between">
                    <div>
                      <span className="font-mono text-xs font-extrabold text-brand-600">
                        #{p.numero} · {p.tipo.toUpperCase()}
                      </span>
                      <h3 className="text-base font-extrabold">{del?.clienteNome || 'Cliente'}</h3>
                    </div>
                    <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${st.cls}`}>
                      {st.label}
                    </span>
                  </div>

                  <div className="mt-2 space-y-1 text-xs text-slate-500">
                    {del?.telefone && (
                      <p className="flex items-center gap-1.5">
                        <Phone className="h-3.5 w-3.5" /> {del.telefone}
                      </p>
                    )}
                    <p className="flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5" /> {del?.endereco || 'Retirada no balcão'}
                    </p>
                    <p className="flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5" /> {formatTimeBR(p.criadoEm)} · Prev. {del?.previsaoMin || 40} min
                    </p>
                  </div>

                  <div className="mt-3 border-t border-stone-200 pt-2.5 text-xs dark:border-slate-800">
                    {items.map((it) => (
                      <p key={it.id}>
                        <strong>{it.quantidade}x</strong> {it.produtoNome} ({it.setorNome})
                      </p>
                    ))}
                    <p className="mt-2 font-mono text-sm font-extrabold">
                      Total: {formatBRL(p.total)}{' '}
                      {del?.taxaEntrega ? <span className="text-[11px] font-normal text-slate-400">(incl. entrega {formatBRL(del.taxaEntrega)})</span> : null}
                    </p>
                  </div>
                </div>

                <div className="mt-4 space-y-2 border-t border-stone-200 pt-3 dark:border-slate-800">
                  {p.tipo === 'delivery' && (
                    <input
                      defaultValue={del?.entregadorNome || ''}
                      onBlur={(e) => {
                        if (e.target.value !== (del?.entregadorNome || '')) {
                          updateDelivery(p.id, { entregadorNome: e.target.value });
                        }
                      }}
                      placeholder="Nome do entregador..."
                      className="cp-input py-1.5 text-xs"
                    />
                  )}
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      onClick={() => updateDelivery(p.id, { statusDelivery: 'em_preparo' })}
                      className="cp-btn-secondary flex-1 py-1 text-[11px]"
                    >
                      Preparo
                    </button>
                    <button
                      onClick={() =>
                        updateDelivery(p.id, {
                          statusDelivery: p.tipo === 'delivery' ? 'saiu_entrega' : 'pronto_retirada',
                        })
                      }
                      className="cp-btn-secondary flex-1 py-1 text-[11px]"
                    >
                      <Bike className="h-3 w-3" />
                      {p.tipo === 'delivery' ? 'Saiu' : 'Pronto'}
                    </button>
                    <button
                      onClick={() => updateDelivery(p.id, { statusDelivery: 'entregue' })}
                      className="cp-btn-primary flex-1 bg-emerald-600 py-1 text-[11px] hover:bg-emerald-700"
                    >
                      <PackageCheck className="h-3 w-3" />
                      Entregue
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* New Delivery Modal */}
      {newOrderModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl dark:bg-[#181B1F]">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold">Novo Pedido — Delivery / Retirada</h3>
              <button onClick={() => setNewOrderModal(false)} className="rounded-lg p-1">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => setTipo('delivery')}
                  className={`rounded-xl py-2 text-xs font-bold ${tipo === 'delivery' ? 'bg-brand-600 text-white' : 'border border-stone-200'}`}
                >
                  Delivery Próprio / Telefone
                </button>
                <button
                  onClick={() => setTipo('retirada')}
                  className={`rounded-xl py-2 text-xs font-bold ${tipo === 'retirada' ? 'bg-brand-600 text-white' : 'border border-stone-200'}`}
                >
                  Retirada no Balcão
                </button>
              </div>

              {clientes.length > 0 && (
                <div>
                  <label className="cp-label">Preencher com cliente cadastrado</label>
                  <select
                    onChange={(e) => {
                      const c = clientes.find((x) => x.id === e.target.value);
                      if (c) {
                        setClienteNome(c.nome);
                        setTelefone(c.telefone);
                        setEndereco(c.endereco || '');
                      }
                    }}
                    className="cp-input text-xs"
                  >
                    <option value="">Selecionar cliente...</option>
                    {clientes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nome} — {c.telefone}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="cp-label">Nome do Cliente</label>
                  <input value={clienteNome} onChange={(e) => setClienteNome(e.target.value)} className="cp-input" />
                </div>
                <div>
                  <label className="cp-label">Telefone</label>
                  <input value={telefone} onChange={(e) => setTelefone(e.target.value)} className="cp-input" />
                </div>
              </div>

              {tipo === 'delivery' && (
                <>
                  <div>
                    <label className="cp-label">Endereço de Entrega</label>
                    <input value={endereco} onChange={(e) => setEndereco(e.target.value)} placeholder="Rua, número, bairro, complemento" className="cp-input" />
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="cp-label">Canal</label>
                      <select value={origem} onChange={(e) => setOrigem(e.target.value as 'proprio' | 'telefone')} className="cp-input text-xs">
                        <option value="telefone">Telefone</option>
                        <option value="proprio">Delivery Próprio</option>
                      </select>
                    </div>
                    <div>
                      <label className="cp-label">Taxa Entrega (R$)</label>
                      <input type="number" step="0.5" value={taxaEntrega} onChange={(e) => setTaxaEntrega(Number(e.target.value))} className="cp-input font-mono" />
                    </div>
                    <div>
                      <label className="cp-label">Previsão (min)</label>
                      <input type="number" value={previsaoMin} onChange={(e) => setPrevisaoMin(Number(e.target.value))} className="cp-input" />
                    </div>
                  </div>
                </>
              )}

              <div className="border-t border-stone-200 pt-3 dark:border-slate-800">
                <label className="cp-label">Adicionar Produtos</label>
                <div className="flex gap-2">
                  <select value={selectedProdId} onChange={(e) => setSelectedProdId(e.target.value)} className="cp-input text-xs">
                    <option value="">Escolha o produto...</option>
                    {produtos
                      .filter((p) => p.ativo && p.disponivel)
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.nome} — {formatBRL(p.preco)}
                        </option>
                      ))}
                  </select>
                  <button onClick={addProduct} className="cp-btn-secondary shrink-0 px-3">
                    <Plus className="h-4 w-4" />
                  </button>
                </div>

                {cart.length > 0 && (
                  <div className="mt-3 space-y-1.5 rounded-xl bg-stone-50 p-3 text-xs dark:bg-slate-900">
                    {cart.map((c) => (
                      <div key={c.produtoId} className="flex justify-between">
                        <span>{c.quantidade}x {c.nome}</span>
                        <span className="font-mono font-bold">{formatBRL(c.preco * c.quantidade)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button onClick={() => setNewOrderModal(false)} className="cp-btn-secondary">Cancelar</button>
              <button disabled={busy || cart.length === 0 || !clienteNome.trim()} onClick={handleSubmit} className="cp-btn-primary">
                <Send className="h-4 w-4" />
                Enviar para Produção
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
