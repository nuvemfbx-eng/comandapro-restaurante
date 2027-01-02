export type Cargo = 'ADMIN' | 'GERENTE' | 'GARCOM' | 'CAIXA' | 'COZINHA' | 'BAR';

export type PermissaoKey =
  | 'dashboard_ver'
  | 'mesas_gerenciar'
  | 'mesas_ver_todas'
  | 'garcom_lancar_pedido'
  | 'pedido_cancelar_enviado'
  | 'kds_cozinha'
  | 'kds_bar'
  | 'caixa_operar'
  | 'caixa_desconto'
  | 'caixa_sangria'
  | 'cardapio_gerenciar'
  | 'estoque_gerenciar'
  | 'impressoras_gerenciar'
  | 'impressao_reimprimir'
  | 'relatorios_ver'
  | 'delivery_gerenciar'
  | 'clientes_gerenciar'
  | 'usuarios_gerenciar'
  | 'configuracoes_gerenciar';

export type PermissoesMap = Record<PermissaoKey, boolean>;

export const PERMISSAO_LABELS: Record<PermissaoKey, string> = {
  dashboard_ver: 'Visualizar Dashboard Administrativo',
  mesas_gerenciar: 'Cadastrar, transferir, juntar e reservar mesas',
  mesas_ver_todas: 'Visualizar mesas ocupadas por outros garçons',
  garcom_lancar_pedido: 'Abrir comandas e lançar pedidos (App Garçom)',
  pedido_cancelar_enviado: 'Cancelar itens já enviados à produção',
  kds_cozinha: 'Operar Monitor KDS da Cozinha',
  kds_bar: 'Operar Monitor KDS do Bar',
  caixa_operar: 'Abrir/fechar caixa e receber pagamentos (PDV)',
  caixa_desconto: 'Aplicar descontos em comandas',
  caixa_sangria: 'Realizar sangrias e suprimentos de caixa',
  cardapio_gerenciar: 'Gerenciar cardápio, preços e adicionais',
  estoque_gerenciar: 'Gerenciar estoque, ficha técnica e compras',
  impressoras_gerenciar: 'Configurar impressoras e setores',
  impressao_reimprimir: 'Autorizar reimpressão manual de pedidos',
  relatorios_ver: 'Consultar e exportar relatórios financeiros',
  delivery_gerenciar: 'Operar pedidos de delivery e retirada',
  clientes_gerenciar: 'Gerenciar clientes e fidelidade',
  usuarios_gerenciar: 'Cadastrar funcionários e alterar permissões',
  configuracoes_gerenciar: 'Editar configurações gerais do restaurante',
};

export const CARGO_LABELS: Record<Cargo, string> = {
  ADMIN: 'Administrador',
  GERENTE: 'Gerente',
  GARCOM: 'Garçom',
  CAIXA: 'Caixa',
  COZINHA: 'Cozinha',
  BAR: 'Bar',
};

export interface CardapioDigitalConfig {
  ativo: boolean;
  tituloBoasVindas?: string;
  subtitulo?: string;
  bannerUrl?: string;
  corDestaque?: string;
  layoutProdutos?: 'grade' | 'lista';
  exibirFotos: boolean;
  exibirDestaques: boolean;
  exibirTempoPreparo: boolean;
  ocultarIndisponiveis: boolean;
  avisoTopo?: string;
  permitirChamarGarcom: boolean;
  permitirPedirConta: boolean;
}

export interface Estabelecimento {
  id: string;
  nome: string;
  cnpj: string;
  endereco: string;
  telefone: string;
  horarioFuncionamento: string;
  logoUrl: string;
  taxaServicoPercentual: number;
  taxaServicoPadraoAtiva: boolean;
  permitirPedidoClienteQr: boolean;
  cardapioDigital?: CardapioDigitalConfig;
  alertaAtrasoPadraoMin: number;
  estornarEstoqueAoCancelarPreparando: boolean;
  limiteDescontoGerentePercentual: number;
  kdsCozinhaAtivo?: boolean;
  kdsBarAtivo?: boolean;
  printAgentToken?: string;
  ownerId: string;
}

export interface Usuario {
  id: string;
  uid?: string;
  nome: string;
  email: string;
  cpf?: string;
  cpfMascarado?: string;
  authEmail?: string;
  fotoUrl?: string;
  cargo: Cargo;
  ativo: boolean;
  primeiroAcesso?: boolean;
  permissoes: PermissoesMap;
  ultimoAcesso?: string;
  estabelecimentoId: string;
}

export interface Setor {
  id: string;
  nome: string;
  codigo: string;
  cor: string;
  ativo: boolean;
  estabelecimentoId: string;
}

export interface Ambiente {
  id: string;
  nome: string;
  ordem: number;
  ativo: boolean;
  estabelecimentoId: string;
}

export type MesaStatus =
  | 'disponivel'
  | 'ocupada'
  | 'aguardando_pagamento'
  | 'pedido_andamento'
  | 'indisponivel';

export interface Mesa {
  id: string;
  numero: string;
  nome: string;
  ambienteId: string;
  capacidade: number;
  posX: number;
  posY: number;
  status: MesaStatus;
  comandaId?: string | null;
  comandaIds?: string[];
  comandasNumeros?: number[];
  garcomId?: string | null;
  garcomNome?: string | null;
  pessoas?: number;
  abertaEm?: string | null;
  estabelecimentoId: string;
}

export interface Reserva {
  id: string;
  mesaId: string;
  mesaNumero: string;
  clienteNome: string;
  telefone: string;
  pessoas: number;
  dataHora: string;
  status: 'confirmada' | 'chegou' | 'cancelada';
  observacoes: string;
  estabelecimentoId: string;
}

export interface Comanda {
  id: string;
  numero: number;
  comandaIndividual?: boolean;
  mesaId?: string | null;
  mesaNumero: string;
  mesasVinculadas?: string[];
  garcomId: string;
  garcomNome: string;
  clienteId?: string | null;
  clienteNome?: string | null;
  clienteCpfMascarado?: string | null;
  clienteTelefone?: string | null;
  pessoas: number;
  tipo: 'salao' | 'delivery' | 'retirada';
  status: 'aberta' | 'aguardando_pagamento' | 'fechada' | 'cancelada';
  saidaLiberada?: boolean;
  subtotal: number;
  taxaServicoAtiva: boolean;
  taxaServico: number;
  desconto: number;
  descontoMotivo?: string;
  total: number;
  valorPago: number;
  abertaEm: string;
  fechadaEm?: string | null;
  fechamentoGarcom?: {
    escopo: 'comanda' | 'mesa';
    garcomId: string;
    garcomNome: string;
    fechadoEm: string;
    valorTotal: number;
    observacao?: string;
    pagamentosInformados: Array<{
      formaPagamento: FormaPagamento;
      valor: number;
      valorRecebido: number;
      troco: number;
      pagadorLabel?: string;
    }>;
    statusConferencia: 'pendente' | 'confirmado' | 'rejeitado';
    conferidoPor?: string;
    conferidoEm?: string;
    motivoRejeicao?: string;
  } | null;
  estabelecimentoId: string;
}

export interface Categoria {
  id: string;
  nome: string;
  descricao?: string;
  ordem: number;
  icone: string;
  ativa: boolean;
  visivelDigital?: boolean;
  estabelecimentoId: string;
}

export interface ProdutoVariacao {
  id: string;
  nome: string;
  preco: number;
  custo?: number;
}

export interface AdicionalOpcao {
  id: string;
  nome: string;
  preco: number;
}

export interface GrupoAdicional {
  id: string;
  nome: string;
  obrigatorio: boolean;
  min: number;
  max: number;
  opcoes: AdicionalOpcao[];
}

export interface FichaTecnicaItem {
  estoqueItemId: string;
  estoqueItemNome: string;
  unidade: string;
  quantidade: number;
}

export interface Produto {
  id: string;
  codigo: string;
  nome: string;
  categoriaId: string;
  descricao: string;
  fotoUrl?: string;
  preco: number;
  custo: number;
  setorId: string;
  tempoPreparoMin: number;
  disponivel: boolean;
  ativo: boolean;
  visivelDigital?: boolean;
  destaqueDigital?: boolean;
  seloDigital?: string;
  ordemDigital?: number;
  tipo: 'simples' | 'combo' | 'variacao';
  variacoes: ProdutoVariacao[];
  gruposAdicionais: GrupoAdicional[];
  fichaTecnica: FichaTecnicaItem[];
  estabelecimentoId: string;
}

export interface PedidoDeliveryInfo {
  clienteNome: string;
  telefone: string;
  endereco: string;
  taxaEntrega: number;
  entregadorNome?: string;
  previsaoMin?: number;
  statusDelivery: 'recebido' | 'em_preparo' | 'saiu_entrega' | 'pronto_retirada' | 'entregue' | 'cancelado';
  origem: 'proprio' | 'telefone' | 'retirada';
}

export interface Pedido {
  id: string;
  numero: number;
  idempotencyKey: string;
  comandaId: string;
  comandaNumero?: number;
  clienteNome?: string | null;
  mesaId?: string | null;
  mesaNumero: string;
  garcomId: string;
  garcomNome: string;
  tipo: 'salao' | 'delivery' | 'retirada';
  status: string;
  total: number;
  observacoes?: string;
  delivery?: PedidoDeliveryInfo | null;
  criadoEm: string;
  estabelecimentoId: string;
}

export type StatusPreparo = 'novo' | 'preparando' | 'finalizando' | 'pronto' | 'entregue' | 'cancelado';

export interface ItemPedidoAdicional {
  grupoNome: string;
  nome: string;
  preco: number;
}

export interface ItemPedido {
  id: string;
  pedidoId: string;
  pedidoNumero: number;
  comandaId: string;
  comandaNumero?: number;
  clienteNome?: string | null;
  mesaId?: string | null;
  mesaNumero: string;
  produtoId: string;
  produtoNome: string;
  categoriaId: string;
  setorId: string;
  setorNome: string;
  garcomId: string;
  garcomNome: string;
  quantidade: number;
  precoUnitario: number;
  custoUnitario: number;
  variacaoNome?: string | null;
  adicionais: ItemPedidoAdicional[];
  observacoes?: string;
  totalItem: number;
  statusPreparo: StatusPreparo;
  tempoPreparoMin: number;
  estoqueBaixado: boolean;
  faltaInsumo?: boolean;
  esclarecimento?: string | null;
  canceladoPor?: string | null;
  canceladoPorNome?: string | null;
  motivoCancelamento?: string | null;
  criadoEm: string;
  iniciadoEm?: string | null;
  prontoEm?: string | null;
  entregueEm?: string | null;
  estabelecimentoId: string;
}

export type TipoConexaoImpressora = 'wifi' | 'rede' | 'usb' | 'navegador';

export interface Impressora {
  id: string;
  nome: string;
  setorId: string;
  setorNome: string;
  tipo: 'termica';
  modelo?: string;
  larguraMm: 80 | 58;
  conexao: TipoConexaoImpressora;
  ip: string;
  porta: number;
  wifiSsid?: string;
  ipFixo?: boolean;
  timeoutMs?: number;
  usbDevice?: string;
  usbLabel?: string;
  usbVendorId?: number;
  usbProductId?: number;
  usbSerialNumber?: string;
  impressoraReservaId?: string | null;
  ativa: boolean;
  online: boolean;
  ultimoHeartbeat?: string | null;
  vias: number;
  cabecalho?: string;
  rodape?: string;
  estabelecimentoId: string;
}

export type StatusImpressao = 'aguardando' | 'enviando' | 'impresso' | 'falha' | 'reenvio_solicitado';

export interface FilaImpressao {
  id: string;
  idempotencyKey: string;
  tipoJob: 'producao' | 'pre_conta' | 'teste' | 'cancelamento';
  pedidoId?: string | null;
  pedidoNumero?: number | null;
  comandaId?: string | null;
  mesaNumero?: string | null;
  garcomNome?: string | null;
  setorId: string;
  setorNome: string;
  impressoraId?: string | null;
  impressoraNome?: string | null;
  itens: Array<{
    quantidade: number;
    produtoNome: string;
    variacaoNome?: string | null;
    adicionais: string[];
    observacoes?: string;
  }>;
  textoCupom: string;
  escposBase64: string;
  status: StatusImpressao;
  tentativas: number;
  ultimoErro?: string | null;
  reenviadoPor?: string | null;
  criadoEm: string;
  impressoEm?: string | null;
  estabelecimentoId: string;
}

export type FormaPagamento = 'dinheiro' | 'pix' | 'debito' | 'credito' | 'voucher' | 'outro';

export const FORMA_PAGAMENTO_LABELS: Record<FormaPagamento, string> = {
  dinheiro: 'Dinheiro',
  pix: 'PIX',
  debito: 'Cartão de Débito',
  credito: 'Cartão de Crédito',
  voucher: 'Voucher / Vale',
  outro: 'Outros',
};

export interface Caixa {
  id: string;
  usuarioId: string;
  usuarioNome: string;
  status: 'aberto' | 'fechado';
  valorInicial: number;
  observacoesAbertura?: string;
  abertoEm: string;
  fechadoEm?: string | null;
  totaisSistema?: Record<string, number>;
  totaisInformados?: Record<string, number>;
  divergencia?: number;
  estabelecimentoId: string;
}

export interface MovimentacaoCaixa {
  id: string;
  caixaId: string;
  tipo: 'abertura' | 'sangria' | 'suprimento' | 'reforco' | 'retirada' | 'fechamento';
  valor: number;
  motivo: string;
  usuarioId: string;
  usuarioNome: string;
  criadoEm: string;
  estabelecimentoId: string;
}

export interface Pagamento {
  id: string;
  comandaId: string;
  caixaId: string;
  formaPagamento: FormaPagamento;
  valor: number;
  valorRecebido: number;
  troco: number;
  pagadorLabel?: string;
  usuarioId: string;
  usuarioNome: string;
  criadoEm: string;
  estabelecimentoId: string;
}

export interface HistoricoCustoInsumo {
  id: string;
  data: string; // YYYY-MM-DD
  valorPago: number;
  quantidadeEmbalagem: number;
  unidadeCompra: string;
  unidadeReceita: string;
  fatorAproveitamento: number;
  custoUnitario: number;
  fornecedor?: string;
  observacao?: string;
  registradoPor?: string;
  criadoEm: string;
}

export interface EstoqueItem {
  id: string;
  nome: string;
  tipo: 'ingrediente' | 'bebida' | 'insumo' | 'revenda' | 'embalagem';
  unidade: string;
  quantidadeAtual: number;
  estoqueMinimo: number;
  custoUnitario: number;
  ultimoValorPago?: number;
  quantidadeEmbalagemCompra?: number;
  unidadeCompra?: string;
  fatorAproveitamento?: number;
  dataUltimaCompra?: string;
  historicoCustos?: HistoricoCustoInsumo[];
  fornecedorId?: string | null;
  ativo: boolean;
  estabelecimentoId: string;
}

export interface MovimentacaoEstoque {
  id: string;
  estoqueItemId: string;
  estoqueItemNome: string;
  tipo: 'entrada' | 'saida_venda' | 'estorno_cancelamento' | 'saida_manual' | 'ajuste' | 'perda' | 'desperdicio' | 'inventario';
  quantidade: number;
  custoUnitario: number;
  itemPedidoId?: string | null;
  motivo: string;
  usuarioId: string;
  usuarioNome: string;
  criadoEm: string;
  estabelecimentoId: string;
}

export interface Fornecedor {
  id: string;
  nome: string;
  cnpj?: string;
  telefone?: string;
  email?: string;
  estabelecimentoId: string;
}

export interface Compra {
  id: string;
  fornecedorId?: string | null;
  fornecedorNome: string;
  notaFiscal?: string;
  itens: Array<{
    estoqueItemId: string;
    estoqueItemNome: string;
    quantidade: number;
    custoUnitario: number;
  }>;
  total: number;
  criadoEm: string;
  estabelecimentoId: string;
}

export interface Despesa {
  id: string;
  descricao: string;
  categoria: string;
  valor: number;
  dataVencimento: string;
  pago: boolean;
  criadoEm: string;
  estabelecimentoId: string;
}

export interface Cliente {
  id: string;
  cpf?: string;
  nome: string;
  telefone: string;
  email?: string;
  dataNascimento?: string;
  endereco?: string;
  preferencias?: string;
  observacoes?: string;
  totalGasto: number;
  totalPedidos: number;
  pontosFidelidade: number;
  estabelecimentoId: string;
}

export interface SolicitacaoMesa {
  id: string;
  mesaId?: string | null;
  mesaNumero: string;
  tipo: 'chamar_garcom' | 'pedir_conta' | 'pedido_qr';
  mensagem: string;
  status: 'pendente' | 'atendida';
  criadoEm: string;
  estabelecimentoId: string;
}

export interface LogAuditoria {
  id: string;
  usuarioId: string;
  usuarioNome: string;
  acao: string;
  entidade: string;
  entidadeId?: string | null;
  detalhes: string;
  criadoEm: string;
  estabelecimentoId: string;
}

export interface LancamentoFluxoCaixa {
  id: string;
  tipo: 'entrada' | 'saida';
  descricao: string;
  categoria: string;
  valor: number;
  dataMovimento: string; // YYYY-MM-DD
  formaPagamento: FormaPagamento | 'transferencia' | 'boleto' | 'outro';
  conta: 'Caixa Físico' | 'Conta Bancária' | 'Carteira Digital / Apps';
  status: 'realizado' | 'previsto';
  observacoes?: string;
  usuarioId?: string;
  usuarioNome?: string;
  criadoEm: string;
  atualizadoEm?: string;
  estabelecimentoId: string;
}

export function formatBRL(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(Number.isFinite(value) ? value : 0);
}

export function formatDateTimeBR(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function formatTimeBR(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function formatDateBR(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(d);
}

export function elapsedMinutes(iso?: string | null): number {
  if (!iso) return 0;
  const diff = Date.now() - new Date(iso).getTime();
  return Math.max(0, Math.floor(diff / 60000));
}

export function formatDuration(iso?: string | null): string {
  const mins = elapsedMinutes(iso);
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}
