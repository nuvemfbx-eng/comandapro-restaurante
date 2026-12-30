import React, { useEffect, useMemo, useState } from 'react';
import { Calculator, Calendar, History, PackagePlus, TrendingDown, TrendingUp, X } from 'lucide-react';
import { apiRequest } from '../lib/api';
import {
  calculateInsumoCost,
  formatUnitCostBR,
  todayDateBRInput,
  UNIDADES_COMPRA_OPCOES,
} from '../lib/insumoCost';
import { EstoqueItem, formatBRL } from '../types/domain';

export type InsumoModalMode = 'create' | 'edit' | 'price_update';

interface InsumoPackageFormModalProps {
  open: boolean;
  mode: InsumoModalMode;
  target?: EstoqueItem | null;
  onClose: () => void;
  onSaved: (item: EstoqueItem, meta?: { updatedProductsCount?: number }) => void;
  onError: (title: string, msg: string) => void;
}

export function InsumoPackageFormModal({
  open,
  mode,
  target,
  onClose,
  onSaved,
  onError,
}: InsumoPackageFormModalProps) {
  const [nome, setNome] = useState('');
  const [tipo, setTipo] = useState<EstoqueItem['tipo']>('ingrediente');
  const [valorPago, setValorPago] = useState<string>('');
  const [quantidadeEmbalagem, setQuantidadeEmbalagem] = useState<string>('1');
  const [unidadeCompra, setUnidadeCompra] = useState<string>('kg');
  const [numeroEmbalagens, setNumeroEmbalagens] = useState<string>('1');
  const [somarAoEstoque, setSomarAoEstoque] = useState(true);
  const [dataCompra, setDataCompra] = useState<string>(() => todayDateBRInput());
  const [fatorAproveitamento, setFatorAproveitamento] = useState<string>('100');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [estoqueMinimoManual, setEstoqueMinimoManual] = useState<string>('');
  const [observacao, setObservacao] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    const today = todayDateBRInput();
    if (mode === 'create' || !target) {
      setNome('');
      setTipo('ingrediente');
      setValorPago('');
      setQuantidadeEmbalagem('1');
      setUnidadeCompra('kg');
      setNumeroEmbalagens('1');
      setSomarAoEstoque(true);
      setDataCompra(today);
      setFatorAproveitamento('100');
      setShowAdvanced(false);
      setEstoqueMinimoManual('');
      setObservacao('');
    } else {
      setNome(target.nome);
      setTipo(target.tipo || 'ingrediente');
      const prevUnCompra =
        target.unidadeCompra ||
        (target.unidade === 'g' ? 'kg' : target.unidade === 'ml' ? 'L' : target.unidade || 'un');
      const prevQtdEmb =
        target.quantidadeEmbalagemCompra ||
        (target.unidade === 'g' && prevUnCompra === 'kg'
          ? 1
          : target.unidade === 'ml' && prevUnCompra === 'L'
          ? 1
          : 1);
      const inferredValor =
        target.ultimoValorPago && target.ultimoValorPago > 0
          ? target.ultimoValorPago
          : target.custoUnitario > 0
          ? Number(
              (
                target.custoUnitario *
                prevQtdEmb *
                (prevUnCompra === 'kg' || prevUnCompra === 'L' ? 1000 : 1)
              ).toFixed(2)
            )
          : 0;

      setValorPago(inferredValor > 0 ? String(inferredValor) : '');
      setQuantidadeEmbalagem(String(prevQtdEmb));
      setUnidadeCompra(prevUnCompra);
      setNumeroEmbalagens('1');
      setSomarAoEstoque(mode === 'price_update');
      setDataCompra(mode === 'price_update' ? today : target.dataUltimaCompra || today);
      setFatorAproveitamento(String(target.fatorAproveitamento || 100));
      setShowAdvanced(false);
      setEstoqueMinimoManual(String(target.estoqueMinimo || 0));
      setObservacao('');
    }
  }, [open, mode, target]);

  const calc = useMemo(() => {
    const v = Number(String(valorPago).replace(',', '.')) || 0;
    const q = Number(String(quantidadeEmbalagem).replace(',', '.')) || 0;
    const nEmb = Number(String(numeroEmbalagens).replace(',', '.')) || 0;
    const apr = Number(String(fatorAproveitamento).replace(',', '.')) || 100;
    return calculateInsumoCost({
      valorPago: v,
      quantidadeEmbalagem: q,
      unidadeCompra,
      fatorAproveitamento: apr,
      numeroEmbalagens: nEmb,
    });
  }, [valorPago, quantidadeEmbalagem, unidadeCompra, numeroEmbalagens, fatorAproveitamento]);

  if (!open) return null;

  const historico = (target?.historicoCustos || []).slice(0, 10);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;

    const vPago = Number(String(valorPago).replace(',', '.'));
    const qEmb = Number(String(quantidadeEmbalagem).replace(',', '.'));
    if (!nome.trim() && mode !== 'price_update') {
      onError('Campo obrigatório', 'Informe o nome do insumo.');
      return;
    }
    if (!Number.isFinite(vPago) || vPago <= 0 || !Number.isFinite(qEmb) || qEmb <= 0) {
      onError('Dados inválidos', 'Informe quanto você pagou e o peso ou quantidade da embalagem.');
      return;
    }

    setBusy(true);
    try {
      if (mode === 'create') {
        const autoMin =
          estoqueMinimoManual.trim() !== ''
            ? Number(estoqueMinimoManual)
            : Math.max(1, Math.round(calc.usableRecipeQtyPerPackage * 0.25));
        const created = await apiRequest<EstoqueItem>('/api/estoque', {
          method: 'POST',
          body: {
            nome: nome.trim(),
            tipo,
            unidade: calc.recipeUnit,
            quantidadeAtual: calc.quantidadeEstoqueGerada,
            estoqueMinimo: autoMin,
            custoUnitario: calc.custoUnitario,
            ultimoValorPago: vPago,
            quantidadeEmbalagemCompra: qEmb,
            unidadeCompra,
            fatorAproveitamento: calc.fatorAproveitamento,
            dataUltimaCompra: dataCompra,
          },
        });
        onSaved(created);
      } else if (mode === 'edit' && target) {
        const updated = await apiRequest<EstoqueItem>(`/api/estoque/${target.id}`, {
          method: 'PATCH',
          body: {
            nome: nome.trim(),
            tipo,
            unidade: calc.recipeUnit,
            estoqueMinimo:
              estoqueMinimoManual.trim() !== '' ? Number(estoqueMinimoManual) : target.estoqueMinimo,
            custoUnitario: calc.custoUnitario,
            ultimoValorPago: vPago,
            quantidadeEmbalagemCompra: qEmb,
            unidadeCompra,
            fatorAproveitamento: calc.fatorAproveitamento,
            dataUltimaCompra: dataCompra,
          },
        });
        onSaved(updated);
      } else if (mode === 'price_update' && target) {
        const updated = await apiRequest<EstoqueItem & { updatedProductsCount?: number }>(
          `/api/estoque/${target.id}/registrar-preco`,
          {
            method: 'POST',
            body: {
              valorPago: vPago,
              quantidadeEmbalagem: qEmb,
              unidadeCompra,
              fatorAproveitamento: calc.fatorAproveitamento,
              dataCompra,
              numeroEmbalagens: Number(String(numeroEmbalagens).replace(',', '.')) || 1,
              somarAoEstoque,
              observacao,
            },
          }
        );
        onSaved(updated, { updatedProductsCount: updated.updatedProductsCount });
      }
      onClose();
    } catch (err) {
      onError('Erro ao salvar insumo', err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const title =
    mode === 'create'
      ? 'Novo Insumo (Cálculo Automático por Embalagem)'
      : mode === 'price_update'
      ? `Registrar Preço / Compra: ${target?.nome || ''}`
      : `Editar Insumo: ${target?.nome || ''}`;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
      <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl dark:bg-[#181B1F]">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-900/30 dark:text-brand-400">
              {mode === 'price_update' ? <Calendar className="h-5 w-5" /> : <PackagePlus className="h-5 w-5" />}
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">{title}</h3>
              <p className="text-xs text-slate-500">
                Informe quanto pagou e o peso/quantidade da embalagem — o custo por {calc.recipeUnit} sai automático.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-stone-100 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {mode !== 'price_update' && (
            <div className="grid gap-3 sm:grid-cols-12">
              <div className="sm:col-span-8">
                <label className="cp-label">Nome do Insumo *</label>
                <input
                  type="text"
                  required
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  placeholder="Ex: Alga Nori, Salmão Fresco, Contra Filé..."
                  className="cp-input"
                  autoFocus
                />
              </div>
              <div className="sm:col-span-4">
                <label className="cp-label">Categoria</label>
                <select
                  value={tipo}
                  onChange={(e) => setTipo(e.target.value as EstoqueItem['tipo'])}
                  className="cp-input"
                >
                  <option value="ingrediente">Ingrediente</option>
                  <option value="insumo">Molho / Insumo</option>
                  <option value="bebida">Bebida</option>
                  <option value="embalagem">Embalagem</option>
                  <option value="revenda">Revenda</option>
                </select>
              </div>
            </div>
          )}

          {/* Bloco objetivo: Quanto pagou + O que vem na embalagem */}
          <div className="rounded-2xl border border-stone-200 bg-stone-50/80 p-4 dark:border-slate-800 dark:bg-slate-900/50">
            <p className="mb-3 flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              <Calculator className="h-3.5 w-3.5 text-brand-600" />
              Custo da Embalagem / Compra
            </p>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="cp-label">Quanto você pagou na embalagem? (R$) *</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={valorPago}
                  onChange={(e) => setValorPago(e.target.value)}
                  placeholder="Ex: 40,00 ou 100,00"
                  className="cp-input font-mono text-base font-extrabold"
                />
              </div>

              <div>
                <label className="cp-label">Data do preço / compra</label>
                <input
                  type="date"
                  value={dataCompra}
                  onChange={(e) => setDataCompra(e.target.value)}
                  className="cp-input font-mono"
                />
              </div>

              <div>
                <label className="cp-label">Peso ou qtd. que vem na embalagem *</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={quantidadeEmbalagem}
                  onChange={(e) => setQuantidadeEmbalagem(e.target.value)}
                  placeholder="Ex: 1 (kg) ou 20 (un)"
                  className="cp-input font-mono text-base font-extrabold"
                />
              </div>

              <div>
                <label className="cp-label">Unidade da embalagem *</label>
                <select
                  value={unidadeCompra}
                  onChange={(e) => setUnidadeCompra(e.target.value)}
                  className="cp-input"
                >
                  {UNIDADES_COMPRA_OPCOES.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Quantas embalagens entraram no estoque */}
            {(mode === 'create' || mode === 'price_update') && (
              <div className="mt-3 grid items-center gap-3 border-t border-stone-200/80 pt-3 sm:grid-cols-2 dark:border-slate-800">
                <div>
                  {mode === 'price_update' ? (
                    <label className="flex cursor-pointer items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200">
                      <input
                        type="checkbox"
                        checked={somarAoEstoque}
                        onChange={(e) => setSomarAoEstoque(e.target.checked)}
                      />
                      Somar entrada no estoque atual
                    </label>
                  ) : (
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      Quantas embalagens entraram agora?
                    </span>
                  )}
                </div>
                {(mode === 'create' || somarAoEstoque) && (
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={numeroEmbalagens}
                      onChange={(e) => setNumeroEmbalagens(e.target.value)}
                      className="cp-input w-28 font-mono font-bold"
                    />
                    <span className="text-xs text-slate-500">embalagem(ns)</span>
                  </div>
                )}
              </div>
            )}

            {/* Resultado Calculado em Tempo Real */}
            <div className="mt-3.5 rounded-xl border border-emerald-300 bg-emerald-50 p-3.5 dark:border-emerald-800 dark:bg-emerald-950/30">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                    Custo Calculado (Ficha Técnica)
                  </p>
                  <p className="mt-0.5 font-mono text-xl font-black text-emerald-700 dark:text-emerald-300">
                    {formatUnitCostBR(calc.custoUnitario)} / {calc.recipeUnit}
                  </p>
                </div>
                <div className="text-right text-[11px] text-emerald-800 dark:text-emerald-300">
                  <p>
                    1 emb. = <strong>{calc.usableRecipeQtyPerPackage} {calc.recipeUnit}</strong>
                    {calc.fatorAproveitamento < 100 ? ` (${calc.fatorAproveitamento}% aprov.)` : ''}
                  </p>
                  {(mode === 'create' || (mode === 'price_update' && somarAoEstoque)) && (
                    <p>
                      Entrada no estoque: <strong>+{calc.quantidadeEstoqueGerada} {calc.recipeUnit}</strong>
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Opções Avançadas (Aproveitamento % / Estoque Mínimo) */}
          <div>
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className="text-xs font-bold text-slate-500 underline decoration-dotted hover:text-slate-800 dark:hover:text-slate-200"
            >
              {showAdvanced
                ? 'Ocultar opções extras (aproveitamento e estoque mínimo)'
                : 'Ajustar rendimento / perda (%) ou estoque mínimo (opcional)'}
            </button>

            {showAdvanced && (
              <div className="mt-2.5 grid gap-3 rounded-xl border border-stone-200 p-3 sm:grid-cols-2 dark:border-slate-800">
                <div>
                  <label className="cp-label">Aproveitamento após limpeza (%)</label>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    value={fatorAproveitamento}
                    onChange={(e) => setFatorAproveitamento(e.target.value)}
                    className="cp-input font-mono"
                  />
                  <p className="mt-1 text-[10px] text-slate-400">
                    Ex: se 1kg de peixe limpo rende 850g, coloque 85%. Padrão: 100%.
                  </p>
                </div>
                {mode !== 'price_update' && (
                  <div>
                    <label className="cp-label">Estoque Mínimo ({calc.recipeUnit})</label>
                    <input
                      type="number"
                      step="0.01"
                      value={estoqueMinimoManual}
                      onChange={(e) => setEstoqueMinimoManual(e.target.value)}
                      placeholder={`Sugestão: ${Math.max(1, Math.round(calc.usableRecipeQtyPerPackage * 0.25))}`}
                      className="cp-input font-mono"
                    />
                  </div>
                )}
                {mode === 'price_update' && (
                  <div>
                    <label className="cp-label">Observação / Fornecedor</label>
                    <input
                      type="text"
                      value={observacao}
                      onChange={(e) => setObservacao(e.target.value)}
                      placeholder="Ex: Ceasa, Atacadão, NF 123..."
                      className="cp-input"
                    />
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Histórico de Preços por Data */}
          {target && historico.length > 0 && (
            <div className="rounded-2xl border border-stone-200 p-3.5 dark:border-slate-800">
              <p className="mb-2 flex items-center gap-1.5 text-xs font-extrabold uppercase text-slate-600 dark:text-slate-300">
                <History className="h-3.5 w-3.5 text-brand-600" />
                Histórico de Preços Registrados por Data
              </p>
              <div className="max-h-36 space-y-1.5 overflow-y-auto pr-1 text-xs">
                {historico.map((h, idx) => {
                  const prevEntry = historico[idx + 1];
                  const diffPct =
                    prevEntry && prevEntry.custoUnitario > 0
                      ? ((h.custoUnitario - prevEntry.custoUnitario) / prevEntry.custoUnitario) * 100
                      : 0;
                  return (
                    <div
                      key={h.id || idx}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-stone-50 px-2.5 py-1.5 dark:bg-slate-900"
                    >
                      <div>
                        <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                          {h.data.split('-').reverse().join('/')}
                        </span>
                        <span className="ml-2 text-slate-500">
                          {formatBRL(h.valorPago)} / {h.quantidadeEmbalagem} {h.unidadeCompra}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-extrabold text-slate-900 dark:text-white">
                          {formatUnitCostBR(h.custoUnitario)}/{h.unidadeReceita}
                        </span>
                        {Math.abs(diffPct) >= 0.5 && (
                          <span
                            className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                              diffPct > 0
                                ? 'bg-rose-100 text-rose-700'
                                : 'bg-emerald-100 text-emerald-700'
                            }`}
                          >
                            {diffPct > 0 ? <TrendingUp className="h-2.5 w-2.5" /> : <TrendingDown className="h-2.5 w-2.5" />}
                            {diffPct > 0 ? '+' : ''}
                            {diffPct.toFixed(0)}%
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button type="button" onClick={onClose} className="cp-btn-secondary">
              Cancelar
            </button>
            <button type="submit" disabled={busy} className="cp-btn-primary">
              {busy
                ? 'Salvando...'
                : mode === 'price_update'
                ? 'Salvar Novo Preço e Recalcular Pratos'
                : mode === 'edit'
                ? 'Salvar Alterações'
                : 'Cadastrar Insumo'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
