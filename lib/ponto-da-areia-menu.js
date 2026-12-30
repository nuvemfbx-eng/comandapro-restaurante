/**
 * Catálogo completo do cardápio Ponto da Areia
 * Extraído integralmente dos 7 cardápios:
 * - Bebidas (Cerveja 600ml, Chopp, Long Neck, Especiais, Cervejas Artesanais, Não Alcoólicas, Drinks, Combos)
 * - Petiscos (e Molhos)
 * - Yakisobas & Harumakis (Salgados e Doces)
 * - Japonês Combinados (Combinados, Temakis, Joes)
 * - Comida Japonesa (Entradas, Sushi 5 und, Sashimis 5 und, Makimonos 5 und, Hot Filadélfia)
 * - Almoço (Especiais, Peixes, Frango, Carnes Nobres, Mais Pedidos + Acompanhamentos)
 * - Churrasco (Sanduíches, Espetinhos, Caldos)
 */

export const PONTO_ESTOQUE_ITENS = [
  // Insumos gerais / base
  { id: 'est-batata', nome: 'Batata Palito Pré-Frita', tipo: 'ingrediente', unidade: 'g', quantidadeAtual: 20000, estoqueMinimo: 4000, custoUnitario: 0.018 },
  { id: 'est-mussarela', nome: 'Queijo Mussarela Ralado', tipo: 'ingrediente', unidade: 'g', quantidadeAtual: 15000, estoqueMinimo: 3000, custoUnitario: 0.042 },
  { id: 'est-queijo', nome: 'Queijo Fatiado / Coalho / Prato', tipo: 'ingrediente', unidade: 'g', quantidadeAtual: 8000, estoqueMinimo: 1500, custoUnitario: 0.045 },
  { id: 'est-calabresa', nome: 'Linguiça Calabresa Defumada', tipo: 'ingrediente', unidade: 'g', quantidadeAtual: 10000, estoqueMinimo: 2000, custoUnitario: 0.038 },
  { id: 'est-molho', nome: 'Molhos Especiais da Casa', tipo: 'insumo', unidade: 'g', quantidadeAtual: 6000, estoqueMinimo: 1000, custoUnitario: 0.03 },
  { id: 'est-molho-tomate', nome: 'Molho de Tomate Caseiro', tipo: 'insumo', unidade: 'g', quantidadeAtual: 6000, estoqueMinimo: 1000, custoUnitario: 0.025 },
  { id: 'est-catupiry', nome: 'Requeijão Catupiry', tipo: 'ingrediente', unidade: 'g', quantidadeAtual: 6000, estoqueMinimo: 1200, custoUnitario: 0.048 },
  { id: 'est-cream-cheese', nome: 'Cream Cheese Culinário', tipo: 'ingrediente', unidade: 'g', quantidadeAtual: 6000, estoqueMinimo: 1200, custoUnitario: 0.045 },
  { id: 'est-bacon', nome: 'Bacon Fatiado / Cubos', tipo: 'ingrediente', unidade: 'g', quantidadeAtual: 6000, estoqueMinimo: 1200, custoUnitario: 0.048 },
  { id: 'est-presunto', nome: 'Presunto Fatiado', tipo: 'ingrediente', unidade: 'g', quantidadeAtual: 5000, estoqueMinimo: 1000, custoUnitario: 0.032 },
  { id: 'est-ovo', nome: 'Ovos Selecionados', tipo: 'ingrediente', unidade: 'un', quantidadeAtual: 120, estoqueMinimo: 24, custoUnitario: 0.8 },

  // Carnes, Frango, Linguiça & Pescados
  { id: 'est-contra-file', nome: 'Contra Filé Bovino', tipo: 'ingrediente', unidade: 'g', quantidadeAtual: 20000, estoqueMinimo: 4000, custoUnitario: 0.068 },
  { id: 'est-file-mignon', nome: 'Filé Bovino Limpo', tipo: 'ingrediente', unidade: 'g', quantidadeAtual: 10000, estoqueMinimo: 2000, custoUnitario: 0.075 },
  { id: 'est-file-frango', nome: 'Filé / Corte de Frango', tipo: 'ingrediente', unidade: 'g', quantidadeAtual: 20000, estoqueMinimo: 4000, custoUnitario: 0.026 },
  { id: 'est-linguica-mineira', nome: 'Linguiça Mineira Artesanal', tipo: 'ingrediente', unidade: 'g', quantidadeAtual: 12000, estoqueMinimo: 2500, custoUnitario: 0.042 },
  { id: 'est-linguica-churrasco', nome: 'Linguiça de Churrasco', tipo: 'ingrediente', unidade: 'g', quantidadeAtual: 12000, estoqueMinimo: 2500, custoUnitario: 0.034 },
  { id: 'est-coracao', nome: 'Coração de Frango', tipo: 'ingrediente', unidade: 'g', quantidadeAtual: 8000, estoqueMinimo: 1500, custoUnitario: 0.039 },
  { id: 'est-picanha-suina', nome: 'Picanha Suína', tipo: 'ingrediente', unidade: 'g', quantidadeAtual: 8000, estoqueMinimo: 1500, custoUnitario: 0.038 },
  { id: 'est-file-peixe', nome: 'Filé de Peixe Fresco', tipo: 'ingrediente', unidade: 'g', quantidadeAtual: 12000, estoqueMinimo: 2500, custoUnitario: 0.055 },
  { id: 'est-camarao', nome: 'Camarão Limpo', tipo: 'ingrediente', unidade: 'g', quantidadeAtual: 10000, estoqueMinimo: 2000, custoUnitario: 0.078 },
  { id: 'est-almondega', nome: 'Almôndegas Temperadas', tipo: 'ingrediente', unidade: 'g', quantidadeAtual: 6000, estoqueMinimo: 1200, custoUnitario: 0.038 },

  // Almoço, Sanduíches, Espetinhos e Caldos
  { id: 'est-arroz-feijao', nome: 'Base Almoço (Arroz, Feijão e Guarnições)', tipo: 'ingrediente', unidade: 'g', quantidadeAtual: 30000, estoqueMinimo: 5000, custoUnitario: 0.015 },
  { id: 'est-pao-frances', nome: 'Pão Francês Fresco', tipo: 'ingrediente', unidade: 'un', quantidadeAtual: 120, estoqueMinimo: 24, custoUnitario: 0.9 },
  { id: 'est-espetinho-carne', nome: 'Espetinho Carne / Misto', tipo: 'ingrediente', unidade: 'un', quantidadeAtual: 100, estoqueMinimo: 20, custoUnitario: 5.5 },
  { id: 'est-espetinho-frango', nome: 'Espetinho Frango / Coração', tipo: 'ingrediente', unidade: 'un', quantidadeAtual: 100, estoqueMinimo: 20, custoUnitario: 4.5 },
  { id: 'est-espetinho-linguica', nome: 'Espetinho Linguiça / Salsichão', tipo: 'ingrediente', unidade: 'un', quantidadeAtual: 100, estoqueMinimo: 20, custoUnitario: 4.2 },
  { id: 'est-espetinho-queijo', nome: 'Espetinho Queijo Coalho', tipo: 'ingrediente', unidade: 'un', quantidadeAtual: 60, estoqueMinimo: 15, custoUnitario: 5.0 },
  { id: 'est-espetinho-kafta', nome: 'Espetinho Kafta', tipo: 'ingrediente', unidade: 'un', quantidadeAtual: 60, estoqueMinimo: 15, custoUnitario: 5.5 },
  { id: 'est-base-caldo', nome: 'Base de Caldos Caseiros', tipo: 'ingrediente', unidade: 'ml', quantidadeAtual: 20000, estoqueMinimo: 4000, custoUnitario: 0.014 },

  // Japonês, Yakisobas & Harumakis
  { id: 'est-macarrao-yakisoba', nome: 'Macarrão para Yakisoba', tipo: 'ingrediente', unidade: 'g', quantidadeAtual: 15000, estoqueMinimo: 3000, custoUnitario: 0.016 },
  { id: 'est-legumes-yakisoba', nome: 'Mix de Legumes Orientais', tipo: 'ingrediente', unidade: 'g', quantidadeAtual: 15000, estoqueMinimo: 3000, custoUnitario: 0.015 },
  { id: 'est-massa-harumaki', nome: 'Massa Crocante para Harumaki', tipo: 'ingrediente', unidade: 'un', quantidadeAtual: 200, estoqueMinimo: 40, custoUnitario: 1.1 },
  { id: 'est-chocolate-doces', nome: 'Recheios Doces (Nutella / Chocolate / Doce de Leite)', tipo: 'ingrediente', unidade: 'g', quantidadeAtual: 8000, estoqueMinimo: 1500, custoUnitario: 0.045 },
  { id: 'est-salmao', nome: 'Salmão Fresco Limpo', tipo: 'ingrediente', unidade: 'g', quantidadeAtual: 15000, estoqueMinimo: 3000, custoUnitario: 0.115 },
  { id: 'est-atum', nome: 'Atum Fresco Limpo', tipo: 'ingrediente', unidade: 'g', quantidadeAtual: 8000, estoqueMinimo: 1500, custoUnitario: 0.085 },
  { id: 'est-peixe-branco', nome: 'Peixe Branco para Sushi', tipo: 'ingrediente', unidade: 'g', quantidadeAtual: 8000, estoqueMinimo: 1500, custoUnitario: 0.068 },
  { id: 'est-haddock', nome: 'Haddock Defumado', tipo: 'ingrediente', unidade: 'g', quantidadeAtual: 4000, estoqueMinimo: 800, custoUnitario: 0.125 },
  { id: 'est-kani', nome: 'Kani Kama', tipo: 'ingrediente', unidade: 'g', quantidadeAtual: 5000, estoqueMinimo: 1000, custoUnitario: 0.042 },
  { id: 'est-arroz-shari', nome: 'Arroz Japonês Shari Temperado', tipo: 'ingrediente', unidade: 'g', quantidadeAtual: 18000, estoqueMinimo: 3000, custoUnitario: 0.018 },
  { id: 'est-nori', nome: 'Alga Marinha Nori', tipo: 'ingrediente', unidade: 'folha', quantidadeAtual: 300, estoqueMinimo: 50, custoUnitario: 0.85 },
  { id: 'est-pepino', nome: 'Pepino Japonês', tipo: 'ingrediente', unidade: 'g', quantidadeAtual: 6000, estoqueMinimo: 1200, custoUnitario: 0.012 },
  { id: 'est-farinha-panko', nome: 'Massa / Farinha Panko para Hot', tipo: 'ingrediente', unidade: 'g', quantidadeAtual: 6000, estoqueMinimo: 1200, custoUnitario: 0.022 },

  // Bebidas
  { id: 'est-cerveja-600', nome: 'Cervejas Garrafa 600ml', tipo: 'bebida', unidade: 'un', quantidadeAtual: 180, estoqueMinimo: 36, custoUnitario: 8.5 },
  { id: 'est-long-neck', nome: 'Cervejas Long Neck', tipo: 'bebida', unidade: 'un', quantidadeAtual: 180, estoqueMinimo: 36, custoUnitario: 5.5 },
  { id: 'est-chopp', nome: 'Barril de Chopp', tipo: 'bebida', unidade: 'ml', quantidadeAtual: 60000, estoqueMinimo: 10000, custoUnitario: 0.014 },
  { id: 'est-refri-lata', nome: 'Refrigerante / Sucos Lata', tipo: 'bebida', unidade: 'un', quantidadeAtual: 180, estoqueMinimo: 36, custoUnitario: 3.1 },
  { id: 'est-agua', nome: 'Água Mineral 500ml', tipo: 'bebida', unidade: 'un', quantidadeAtual: 120, estoqueMinimo: 24, custoUnitario: 1.5 },
  { id: 'est-destilados', nome: 'Destilados (Cachaça / Vodka / Gin / Whisky)', tipo: 'bebida', unidade: 'ml', quantidadeAtual: 12000, estoqueMinimo: 2000, custoUnitario: 0.055 },
];

export const PONTO_CATEGORIAS = [
  { id: 'cat-cervejas-600', nome: 'Cervejas 600ml', ordem: 1, icone: 'beer', ativa: true, visivelDigital: true },
  { id: 'cat-chopp', nome: 'Chopp', ordem: 2, icone: 'beer', ativa: true, visivelDigital: true },
  { id: 'cat-long-neck', nome: 'Long Neck', ordem: 3, icone: 'beer', ativa: true, visivelDigital: true },
  { id: 'cat-especiais-bebidas', nome: 'Especiais & Ice', ordem: 4, icone: 'wine', ativa: true, visivelDigital: true },
  { id: 'cat-artesanais', nome: 'Cervejas Artesanais', ordem: 5, icone: 'beer', ativa: true, visivelDigital: true },
  { id: 'cat-nao-alcoolicas', nome: 'Não Alcoólicas', ordem: 6, icone: 'cup-soda', ativa: true, visivelDigital: true },
  { id: 'cat-drinks', nome: 'Drinks', ordem: 7, icone: 'wine', ativa: true, visivelDigital: true },
  { id: 'cat-combos-bebidas', nome: 'Combos de Bebidas', ordem: 8, icone: 'wine', ativa: true, visivelDigital: true },
  { id: 'cat-petiscos', nome: 'Petiscos', ordem: 9, icone: 'utensils', ativa: true, visivelDigital: true },
  { id: 'cat-sanduiches', nome: 'Sanduíches na Brasa', ordem: 10, icone: 'chef-hat', ativa: true, visivelDigital: true },
  { id: 'cat-espetinhos', nome: 'Espetinhos', ordem: 11, icone: 'flame', ativa: true, visivelDigital: true },
  { id: 'cat-caldos', nome: 'Caldos', ordem: 12, icone: 'soup', ativa: true, visivelDigital: true },
  { id: 'cat-almoco', nome: 'Almoço', ordem: 13, icone: 'chef-hat', ativa: true, visivelDigital: true },
  { id: 'cat-yakisobas', nome: 'Yakisobas', ordem: 14, icone: 'soup', ativa: true, visivelDigital: true },
  { id: 'cat-harumakis', nome: 'Harumakis', ordem: 15, icone: 'utensils', ativa: true, visivelDigital: true },
  { id: 'cat-combinados', nome: 'Combinados Japa', ordem: 16, icone: 'fish', ativa: true, visivelDigital: true },
  { id: 'cat-temakis', nome: 'Temakis', ordem: 17, icone: 'fish', ativa: true, visivelDigital: true },
  { id: 'cat-joes', nome: 'Joes', ordem: 18, icone: 'fish', ativa: true, visivelDigital: true },
  { id: 'cat-entradas-japa', nome: 'Entradas Japonesas', ordem: 19, icone: 'salad', ativa: true, visivelDigital: true },
  { id: 'cat-sushi-sashimi', nome: 'Sushi & Sashimi', ordem: 20, icone: 'fish', ativa: true, visivelDigital: true },
  { id: 'cat-makimonos-hots', nome: 'Makimonos & Hot Filadélfia', ordem: 21, icone: 'fish', ativa: true, visivelDigital: true },
];

const STOCK_LOOKUP = new Map(PONTO_ESTOQUE_ITENS.map((item) => [item.id, item]));

function ft(id, quantidade) {
  const item = STOCK_LOOKUP.get(id);
  return {
    estoqueItemId: id,
    estoqueItemNome: item?.nome || 'Insumo',
    unidade: item?.unidade || 'g',
    quantidade,
  };
}

// Grupos de adicionais reutilizáveis dos próprios cardápios
const MOLHOS_OPCOES = [
  { id: 'mol-billy-jack', nome: 'Billy Jack' },
  { id: 'mol-barbecue', nome: 'Barbecue' },
  { id: 'mol-teriyaki', nome: 'Teriyaki' },
  { id: 'mol-tartaro', nome: 'Tártaro' },
  { id: 'mol-maionese', nome: 'Maionese Temperada' },
  { id: 'mol-rose', nome: 'Rosé' },
  { id: 'mol-mostarda-mel', nome: 'Mostarda e Mel' },
  { id: 'mol-vinagrete', nome: 'Vinagrete' },
];

const GRUPOS_MOLHOS_PETISCO = [
  {
    id: 'grp-molhos-inclusos',
    nome: 'Molhos Inclusos (direito a até 2 molhos)',
    obrigatorio: false,
    min: 0,
    max: 2,
    opcoes: MOLHOS_OPCOES.map((o) => ({ ...o, preco: 0 })),
  },
  {
    id: 'grp-molhos-extras',
    nome: 'Molho Extra (+ R$ 3,00)',
    obrigatorio: false,
    min: 0,
    max: 4,
    opcoes: MOLHOS_OPCOES.map((o) => ({ id: `${o.id}-ex`, nome: `${o.nome} (Extra)`, preco: 3.0 })),
  },
];

const GRUPOS_SANDUICHE = [
  {
    id: 'grp-molho-sanduiche',
    nome: 'Molho à sua escolha',
    obrigatorio: false,
    min: 0,
    max: 1,
    opcoes: [
      { id: 'sm-catupiry', nome: 'Catupiry', preco: 0 },
      { id: 'sm-cream-cheese', nome: 'Cream Cheese', preco: 0 },
      { id: 'sm-4-queijos', nome: '4 Queijos', preco: 0 },
    ],
  },
];

const GRUPOS_ESPETINHO = [
  {
    id: 'grp-espeto-prato',
    nome: 'Opção no Prato',
    obrigatorio: false,
    min: 0,
    max: 1,
    opcoes: [{ id: 'esp-prato', nome: 'No Prato com Molho e Farofa', preco: 5.0 }],
  },
];

const GRUPOS_ALMOCO = [
  {
    id: 'grp-almoco-acomp',
    nome: 'Escolha 4 Acompanhamentos',
    obrigatorio: false,
    min: 0,
    max: 4,
    opcoes: [
      { id: 'ac-arroz', nome: 'Arroz', preco: 0 },
      { id: 'ac-feijao', nome: 'Feijão', preco: 0 },
      { id: 'ac-farofa', nome: 'Farofa', preco: 0 },
      { id: 'ac-batata', nome: 'Batata Frita', preco: 0 },
      { id: 'ac-salada', nome: 'Salada Verde', preco: 0 },
      { id: 'ac-sunomono', nome: 'Sunomono', preco: 0 },
      { id: 'ac-macarrao', nome: 'Macarrão', preco: 0 },
      { id: 'ac-campanha', nome: 'Molho à Campanha', preco: 0 },
      { id: 'ac-pure', nome: 'Purê', preco: 0 },
      { id: 'ac-pirao', nome: 'Pirão', preco: 0 },
    ],
  },
];

const GRUPOS_TEMAKI = [
  {
    id: 'grp-temaki-preparo',
    nome: 'Preparo do Temaki',
    obrigatorio: false,
    min: 0,
    max: 1,
    opcoes: [
      { id: 'tmk-cru', nome: 'Cru (Tradicional)', preco: 0 },
      { id: 'tmk-frito', nome: 'Frito (Empanado)', preco: 0 },
    ],
  },
];

/**
 * Monta todos os produtos dos 7 cardápios do Ponto da Areia resolvendo os IDs reais dos setores.
 */
export function buildPontoDaAreiaProducts({
  barSetorId = 'setor-bar',
  cozinhaSetorId = 'setor-cozinha',
  japonesSetorId = 'setor-japones',
  petiscosSetorId = 'setor-petiscos',
  churrasqueiraSetorId = 'setor-churrasqueira',
} = {}) {
  const list = [];
  let seq = 1;

  const add = (item) => {
    const idx = seq++;
    const prefix =
      item.setorId === barSetorId
        ? 'BAR'
        : item.setorId === japonesSetorId
        ? 'JAP'
        : item.setorId === petiscosSetorId
        ? 'PET'
        : item.setorId === churrasqueiraSetorId
        ? 'CHU'
        : 'COZ';

    list.push({
      id: item.id,
      codigo: item.codigo || `${prefix}${String(idx).padStart(3, '0')}`,
      nome: item.nome,
      categoriaId: item.categoriaId,
      descricao: item.descricao || '',
      fotoUrl: '',
      preco: Number(item.preco),
      custo: Number(item.custo ?? Number((item.preco * 0.35).toFixed(2))),
      setorId: item.setorId,
      tempoPreparoMin: item.tempoPreparoMin || 10,
      disponivel: true,
      ativo: true,
      visivelDigital: true,
      destaqueDigital: Boolean(item.destaqueDigital),
      seloDigital: item.seloDigital || '',
      ordemDigital: item.ordemDigital || idx,
      tipo: item.variacoes && item.variacoes.length > 0 ? 'variacao' : 'simples',
      variacoes: item.variacoes || [],
      gruposAdicionais: item.gruposAdicionais || [],
      fichaTecnica: item.fichaTecnica || [],
    });
  };

  // =========================================================================
  // 1. BEBIDAS (Setor Bar)
  // =========================================================================
  const cervejas600 = [
    ['prod-cerv600-amstel', 'Amstel 600ml', 13.0],
    ['prod-cerv600-antarctica', 'Antarctica 600ml', 13.0],
    ['prod-cerv600-brahma', 'Brahma 600ml', 13.0],
    ['prod-cerv600-stella', 'Stella Artois 600ml', 17.0],
    ['prod-cerv600-heineken', 'Heineken 600ml', 18.0, true, 'Mais Pedida'],
  ];
  for (const [id, nome, preco, destaque, selo] of cervejas600) {
    add({
      id,
      nome,
      categoriaId: 'cat-cervejas-600',
      descricao: 'Cerveja garrafa 600ml servida bem gelada.',
      preco,
      setorId: barSetorId,
      tempoPreparoMin: 2,
      destaqueDigital: Boolean(destaque),
      seloDigital: selo || '',
      fichaTecnica: [ft('est-cerveja-600', 1)],
    });
  }

  const chopps = [
    ['prod-chopp-pilsen-tulipa', 'Chopp Pilsen Tulipa', 5.9, 300],
    ['prod-chopp-pilsen-caneca', 'Chopp Pilsen Caneca Zero Grau', 9.9, 500],
    ['prod-chopp-noi-tulipa', 'Chopp Noi Bionda Oro Tulipa', 7.9, 300],
    ['prod-chopp-noi-caneca', 'Chopp Noi Bionda Oro Caneca Zero Grau', 13.9, 500],
  ];
  for (const [id, nome, preco, ml] of chopps) {
    add({
      id,
      nome,
      categoriaId: 'cat-chopp',
      descricao: 'Chopp tirado na hora em copo ou caneca congelada.',
      preco,
      setorId: barSetorId,
      tempoPreparoMin: 3,
      fichaTecnica: [ft('est-chopp', ml)],
    });
  }

  const longNecks = [
    ['prod-ln-imperio-verde', 'Império Verde (Long Neck)', 9.0],
    ['prod-ln-imperio-gold', 'Império Gold (Long Neck)', 9.0],
    ['prod-ln-heineken', 'Heineken (Long Neck)', 13.0],
    ['prod-ln-heineken-zero', 'Heineken Zero (Long Neck)', 13.0],
    ['prod-ln-stella', 'Stella Artois (Long Neck)', 13.0],
    ['prod-ln-corona', 'Corona (Long Neck)', 16.0],
  ];
  for (const [id, nome, preco] of longNecks) {
    add({
      id,
      nome,
      categoriaId: 'cat-long-neck',
      descricao: 'Cerveja Long Neck gelada.',
      preco,
      setorId: barSetorId,
      tempoPreparoMin: 2,
      fichaTecnica: [ft('est-long-neck', 1)],
    });
  }

  const especiaisBeb = [
    ['prod-esp-skol-beats', 'Skol Beats GT', 10.0],
    ['prod-esp-kovak-ice', 'Kovak Ice', 11.0],
    ['prod-esp-smirnoff-ice', 'Smirnoff Ice', 15.0],
    ['prod-esp-xeque-mate', 'Xeque Mate', 15.0],
  ];
  for (const [id, nome, preco] of especiaisBeb) {
    add({
      id,
      nome,
      categoriaId: 'cat-especiais-bebidas',
      preco,
      setorId: barSetorId,
      tempoPreparoMin: 2,
      fichaTecnica: [ft('est-long-neck', 1)],
    });
  }

  const artesanais = [
    ['prod-art-baden-cristal', 'Baden Baden Cristal 600ml', 24.9],
    ['prod-art-colorado-appia', 'Colorado Appia 600ml', 26.9],
    ['prod-art-baden-red', 'Baden Baden Red Ale 600ml', 28.9],
    ['prod-art-colorado-indica', 'Colorado Indica 600ml', 28.9],
    ['prod-art-hocus-orange', 'Hocus Pocus Orange Sunshine 500ml', 29.9],
    ['prod-art-hocus-interstellar', 'Hocus Pocus Interstellar 500ml', 32.9],
  ];
  for (const [id, nome, preco] of artesanais) {
    add({
      id,
      nome,
      categoriaId: 'cat-artesanais',
      descricao: 'Cerveja artesanal selecionada.',
      preco,
      setorId: barSetorId,
      tempoPreparoMin: 2,
      fichaTecnica: [ft('est-cerveja-600', 1)],
    });
  }

  const naoAlcoolicas = [
    ['prod-na-guaravita', 'Guaravita', 3.0, 'est-refri-lata'],
    ['prod-na-agua', 'Água', 4.0, 'est-agua'],
    ['prod-na-agua-gas', 'Água com Gás', 6.0, 'est-agua'],
    ['prod-na-guaraviton', 'Guaraviton', 7.0, 'est-refri-lata'],
    ['prod-na-refri-lata', 'Refrigerante Lata', 8.0, 'est-refri-lata'],
    ['prod-na-agua-tonica', 'Água Tônica', 8.0, 'est-refri-lata'],
    ['prod-na-mate', 'Mate', 8.0, 'est-refri-lata'],
    ['prod-na-mate-limao', 'Mate Limão', 8.0, 'est-refri-lata'],
    ['prod-na-del-valle', 'Del Valle', 8.0, 'est-refri-lata'],
    ['prod-na-h2oh-limao', 'H2OH! Limão', 11.0, 'est-refri-lata'],
    ['prod-na-h2oh-limoneto', 'H2OH! Limoneto', 11.0, 'est-refri-lata'],
    ['prod-na-red-bull', 'Red Bull', 17.0, 'est-refri-lata'],
  ];
  for (const [id, nome, preco, stockId] of naoAlcoolicas) {
    const gruposAdicionais =
      id === 'prod-na-refri-lata'
        ? [
            {
              id: 'grp-sabor-refri',
              nome: 'Sabor (opcional)',
              obrigatorio: false,
              min: 0,
              max: 1,
              opcoes: [
                { id: 'rf-coca', nome: 'Coca-Cola', preco: 0 },
                { id: 'rf-coca-zero', nome: 'Coca-Cola Zero', preco: 0 },
                { id: 'rf-guarana', nome: 'Guaraná', preco: 0 },
                { id: 'rf-sprite', nome: 'Sprite', preco: 0 },
                { id: 'rf-fanta', nome: 'Fanta', preco: 0 },
              ],
            },
          ]
        : [];
    add({
      id,
      nome,
      categoriaId: 'cat-nao-alcoolicas',
      preco,
      setorId: barSetorId,
      tempoPreparoMin: 2,
      gruposAdicionais,
      fichaTecnica: [ft(stockId, 1)],
    });
  }

  const drinks = [
    ['prod-drk-caipirinha-nac', 'Caipirinha Nacional', 16.0],
    ['prod-drk-caipirinha-imp', 'Caipirinha Importada', 19.0],
    ['prod-drk-caipivodka-nac', 'Caipivodka Nacional', 18.0],
    ['prod-drk-caipivodka-imp', 'Caipivodka Importada', 22.0],
    ['prod-drk-caipisake', 'Caipisakê', 20.0],
    ['prod-drk-cuba-libre', 'Cuba Libre', 22.0],
    ['prod-drk-gin-tonica', 'Gin Tônica', 26.0],
    ['prod-drk-mojito', 'Mojito', 26.0],
    ['prod-drk-sex-on-the-beach', 'Sex on the Beach', 27.0],
    ['prod-drk-pina-colada', 'Piña Colada', 28.0],
    ['prod-drk-lagoa-azul', 'Lagoa Azul', 29.0],
    ['prod-drk-gin-energetico', 'Gin com Energético', 29.0],
    ['prod-drk-aperol-spritz', 'Aperol Spritz', 30.0, true, 'Clássico'],
    ['prod-drk-dos-cria', 'Dos Cria', 32.0, true, 'Da Casa'],
  ];
  for (const [id, nome, preco, destaque, selo] of drinks) {
    add({
      id,
      nome,
      categoriaId: 'cat-drinks',
      descricao: 'Drink preparado na hora no bar.',
      preco,
      setorId: barSetorId,
      tempoPreparoMin: 5,
      destaqueDigital: Boolean(destaque),
      seloDigital: selo || '',
      fichaTecnica: [ft('est-destilados', 60)],
    });
  }

  const combosBeb = [
    ['prod-cmb-smirnoff-sucos', 'Combo Smirnoff + 5 Sucos', 155.0],
    ['prod-cmb-smirnoff-rb', 'Combo Smirnoff + 5 Red Bull', 179.0],
    ['prod-cmb-absolut-rb', 'Combo Absolut + 5 Red Bull', 219.0],
    ['prod-cmb-gin-nac-tonica', 'Combo Gin Nacional + 5 Tônicas', 189.0],
    ['prod-cmb-gin-imp-tonica', 'Combo Gin Importado + 5 Tônicas', 239.0],
    ['prod-cmb-gin-nac-rb', 'Combo Gin Nacional + 5 Red Bull', 219.0],
    ['prod-cmb-gin-imp-rb', 'Combo Gin Importado + 5 Red Bull', 259.0],
    ['prod-cmb-whisky-nac-rb', 'Combo Whisky Nacional + 5 Red Bull', 239.0],
    ['prod-cmb-whisky-imp-rb', 'Combo Whisky Importado + 5 Red Bull', 295.0],
  ];
  for (const [id, nome, preco] of combosBeb) {
    add({
      id,
      nome,
      categoriaId: 'cat-combos-bebidas',
      descricao: 'Garrafa acompanhada de 5 acompanhamentos e gelo.',
      preco,
      setorId: barSetorId,
      tempoPreparoMin: 5,
      fichaTecnica: [ft('est-destilados', 750), ft('est-refri-lata', 5)],
    });
  }

  // =========================================================================
  // 2. PETISCOS (Setor Petiscos)
  // =========================================================================
  const petiscos = [
    ['prod-pet-fritas-comum', 'Fritas Comum', 28.0, 'Porção generosa de batata frita crocante. Direito a 2 molhos.', [ft('est-batata', 450)]],
    ['prod-pet-fritas-bacon', 'Fritas c/ Bacon + Mussarela Gratinada', 39.0, 'Batata frita com bacon crocante e mussarela gratinada. Direito a 2 molhos.', [ft('est-batata', 450), ft('est-bacon', 100), ft('est-mussarela', 120)]],
    ['prod-pet-fritas-catupiry-contra', 'Fritas c/ Catupiry + Contra Filé + Mussarela Gratinada', 49.0, 'Batata frita com tiras de contra filé, Catupiry e mussarela gratinada. Direito a 2 molhos.', [ft('est-batata', 450), ft('est-contra-file', 220), ft('est-catupiry', 100), ft('est-mussarela', 120)]],
    ['prod-pet-frango-passarinho', 'Frango à Passarinho', 38.0, 'Crocante e bem temperado. Direito a 2 molhos.', [ft('est-file-frango', 500)]],
    ['prod-pet-calabresa-acebolada', 'Calabresa Acebolada', 30.0, 'Linguiça calabresa fatiada e acebolada. Direito a 2 molhos.', [ft('est-calabresa', 400)]],
    ['prod-pet-calabresa-fritas', 'Calabresa Acebolada + Fritas', 48.0, 'Calabresa acebolada acompanhada de fritas. Direito a 2 molhos.', [ft('est-calabresa', 350), ft('est-batata', 400)]],
    ['prod-pet-carpaccio', 'Carpaccio', 39.0, 'Azeite trufado, molho de ervas, parmesão. Direito a 2 molhos.', [ft('est-file-mignon', 180), ft('est-molho', 40)]],
    ['prod-pet-gurjao-frango', 'Gurjão de Frango', 38.0, 'Iscas de frango empanadas e crocantes. Direito a 2 molhos.', [ft('est-file-frango', 450)]],
    ['prod-pet-gurjao-frango-fritas', 'Gurjão de Frango + Fritas', 56.0, 'Iscas de frango empanadas com batata frita. Direito a 2 molhos.', [ft('est-file-frango', 400), ft('est-batata', 400)]],
    ['prod-pet-gurjao-peixe', 'Gurjão de Peixe', 43.0, 'Iscas de peixe empanadas e sequinhas. Direito a 2 molhos.', [ft('est-file-peixe', 450)]],
    ['prod-pet-gurjao-peixe-fritas', 'Gurjão de Peixe + Fritas', 58.0, 'Gurjão de peixe crocante acompanhado de fritas. Direito a 2 molhos.', [ft('est-file-peixe', 400), ft('est-batata', 400)]],
    ['prod-pet-gurjao-misto', 'Gurjão de Frango + Gurjão de Peixe', 72.0, 'Combinação de gurjão de frango e gurjão de peixe. Direito a 2 molhos.', [ft('est-file-frango', 350), ft('est-file-peixe', 350)]],
    ['prod-pet-file-acebolado', 'Filé Acebolado', 49.0, 'Iscas de filé na chapa com cebola. Direito a 2 molhos.', [ft('est-file-mignon', 400)]],
    ['prod-pet-file-acebolado-fritas', 'Filé Acebolado + Fritas', 67.0, 'Iscas de filé acebolado com batata frita. Direito a 2 molhos.', [ft('est-file-mignon', 380), ft('est-batata', 400)]],
    ['prod-pet-linguica-mineira', 'Linguiça Mineira', 49.0, 'Porção de linguiça mineira artesanal na brasa. Direito a 2 molhos.', [ft('est-linguica-mineira', 450)]],
    ['prod-pet-linguica-mineira-fritas', 'Linguiça Mineira + Fritas', 67.0, 'Linguiça mineira artesanal acompanhada de fritas. Direito a 2 molhos.', [ft('est-linguica-mineira', 400), ft('est-batata', 400)]],
    ['prod-pet-camarao-crocante', 'Camarão Crocante', 49.0, 'Camarões empanados super crocantes. Direito a 2 molhos.', [ft('est-camarao', 350)]],
    ['prod-pet-camarao-catupiry', 'Camarão Crocante + Catupiry', 62.0, 'Camarão crocante servido com Catupiry cremoso. Direito a 2 molhos.', [ft('est-camarao', 350), ft('est-catupiry', 120)]],
    ['prod-pet-churrasco-misto', 'Churrasco Misto (Porção)', 63.0, 'Contra Filé, Linguiça de churrasco e Frango. Direito a 2 molhos.', [ft('est-contra-file', 250), ft('est-linguica-churrasco', 200), ft('est-file-frango', 200)]],
    ['prod-pet-churrasco-casa', 'Churrasco da Casa', 84.0, 'Contra Filé, Linguiça de churrasco, Linguiça Mineira, Frango e coração. Direito a 2 molhos.', [ft('est-contra-file', 250), ft('est-linguica-churrasco', 180), ft('est-linguica-mineira', 180), ft('est-file-frango', 180), ft('est-coracao', 150)], true, 'Para Compartilhar'],
  ];
  for (const [id, nome, preco, descricao, ficha, destaque, selo] of petiscos) {
    add({
      id,
      nome,
      categoriaId: 'cat-petiscos',
      descricao,
      preco,
      setorId: petiscosSetorId,
      tempoPreparoMin: 18,
      destaqueDigital: Boolean(destaque),
      seloDigital: selo || '',
      gruposAdicionais: GRUPOS_MOLHOS_PETISCO,
      fichaTecnica: ficha,
    });
  }

  add({
    id: 'prod-pet-molho-extra',
    nome: 'Molho Extra',
    categoriaId: 'cat-petiscos',
    descricao: 'Porção individual de molho extra: Billy Jack, Barbecue, Teriyaki, Tártaro, Maionese Temperada, Rosé, Mostarda e Mel ou Vinagrete.',
    preco: 3.0,
    setorId: petiscosSetorId,
    tempoPreparoMin: 2,
    gruposAdicionais: [
      {
        id: 'grp-sabor-molho-extra',
        nome: 'Escolha o Molho',
        obrigatorio: false,
        min: 0,
        max: 1,
        opcoes: MOLHOS_OPCOES.map((o) => ({ ...o, preco: 0 })),
      },
    ],
    fichaTecnica: [ft('est-molho', 50)],
  });

  // =========================================================================
  // 3. CHURRASCO (Sanduíches, Espetinhos e Caldos)
  // =========================================================================
  const sanduiches = [
    ['prod-snd-gragoata', 'Gragoatá - Filé de Frango', 24.0, 'No pão francês com mussarela, alface, cebola, tomate e molho à sua escolha.', [ft('est-pao-frances', 1), ft('est-file-frango', 160), ft('est-mussarela', 60)]],
    ['prod-snd-itaipu', 'Itaipu - Linguiça de Churrasco', 26.0, 'No pão francês com mussarela, alface, cebola, tomate e molho à sua escolha.', [ft('est-pao-frances', 1), ft('est-linguica-churrasco', 180), ft('est-mussarela', 60)]],
    ['prod-snd-icarai', 'Icaraí - Contra Filé', 28.0, 'No pão francês com mussarela, alface, cebola, tomate e molho à sua escolha.', [ft('est-pao-frances', 1), ft('est-contra-file', 180), ft('est-mussarela', 60)]],
    ['prod-snd-itaqua', 'Itaqua - Linguiça Mineira', 29.0, 'No pão francês com mussarela, alface, cebola, tomate e molho à sua escolha.', [ft('est-pao-frances', 1), ft('est-linguica-mineira', 180), ft('est-mussarela', 60)]],
    ['prod-snd-camboinhas', 'Camboinhas - Coração', 32.0, 'No pão francês com mussarela, alface, cebola, tomate e molho à sua escolha.', [ft('est-pao-frances', 1), ft('est-coracao', 180), ft('est-mussarela', 60)]],
    ['prod-snd-cancun', 'Cancún - Contra Filé, Frango e Linguiça Mineira', 35.0, 'No pão francês com mussarela, alface, cebola, tomate e molho à sua escolha.', [ft('est-pao-frances', 1), ft('est-contra-file', 100), ft('est-file-frango', 100), ft('est-linguica-mineira', 100), ft('est-mussarela', 60)]],
    ['prod-snd-bauru', 'Bauru - Contra Filé, Queijo, Presunto, Ovo, Salada e Batata Frita', 38.0, 'Bauru completo no pão francês acompanhado de batata frita.', [ft('est-pao-frances', 1), ft('est-contra-file', 160), ft('est-mussarela', 60), ft('est-presunto', 50), ft('est-ovo', 1), ft('est-batata', 150)], true, 'Na Brasa'],
  ];
  for (const [id, nome, preco, descricao, ficha, destaque, selo] of sanduiches) {
    add({
      id,
      nome,
      categoriaId: 'cat-sanduiches',
      descricao,
      preco,
      setorId: churrasqueiraSetorId,
      tempoPreparoMin: 14,
      destaqueDigital: Boolean(destaque),
      seloDigital: selo || '',
      gruposAdicionais: GRUPOS_SANDUICHE,
      fichaTecnica: ficha,
    });
  }

  const espetinhos = [
    ['prod-esp-salsichao', 'Espetinho de Salsichão', 14.0, 'est-espetinho-linguica'],
    ['prod-esp-frango', 'Espetinho de Frango', 14.0, 'est-espetinho-frango'],
    ['prod-esp-linguica', 'Espetinho de Linguiça', 14.0, 'est-espetinho-linguica'],
    ['prod-esp-queijo-coalho', 'Espetinho de Queijo Coalho', 15.0, 'est-espetinho-queijo'],
    ['prod-esp-kafta', 'Espetinho de Kafta', 16.0, 'est-espetinho-kafta'],
    ['prod-esp-carne', 'Espetinho de Carne', 16.0, 'est-espetinho-carne'],
    ['prod-esp-misto', 'Espetinho Misto', 16.0, 'est-espetinho-carne'],
    ['prod-esp-linguica-mineira', 'Espetinho de Linguiça Mineira', 16.0, 'est-espetinho-linguica'],
    ['prod-esp-coracao', 'Espetinho de Coração', 16.0, 'est-espetinho-frango'],
    ['prod-esp-kafta-recheada', 'Espetinho de Kafta Recheada', 18.0, 'est-espetinho-kafta'],
  ];
  for (const [id, nome, preco, stockId] of espetinhos) {
    add({
      id,
      nome,
      categoriaId: 'cat-espetinhos',
      descricao: 'Assado na brasa. Opção no prato com molho e farofa (+ R$ 5,00).',
      preco,
      setorId: churrasqueiraSetorId,
      tempoPreparoMin: 12,
      gruposAdicionais: GRUPOS_ESPETINHO,
      fichaTecnica: [ft(stockId, 1)],
    });
  }

  const caldos = [
    ['prod-cld-especial', 'Caldo Especial da Casa', 19.9, [ft('est-base-caldo', 450), ft('est-contra-file', 60)]],
    ['prod-cld-feijao', 'Caldo de Feijão', 19.9, [ft('est-base-caldo', 450), ft('est-bacon', 40)]],
    ['prod-cld-verde', 'Caldo Verde', 19.9, [ft('est-base-caldo', 450), ft('est-calabresa', 50)]],
    ['prod-cld-ervilha', 'Caldo de Ervilha', 19.9, [ft('est-base-caldo', 450), ft('est-bacon', 40)]],
    ['prod-cld-feijao-camarao', 'Caldo de Feijão Branco com Camarão', 23.9, [ft('est-base-caldo', 450), ft('est-camarao', 90)]],
  ];
  for (const [id, nome, preco, ficha] of caldos) {
    add({
      id,
      nome,
      categoriaId: 'cat-caldos',
      descricao: 'Feito na hora com ingredientes selecionados.',
      preco,
      setorId: cozinhaSetorId,
      tempoPreparoMin: 10,
      fichaTecnica: ficha,
    });
  }

  // =========================================================================
  // 4. ALMOÇO (Setor Cozinha)
  // =========================================================================
  const almocos = [
    ['prod-alm-calabresa', 'Calabresa Acebolada (Almoço)', 20.9, 'Fatias de calabresa douradas com cebolas. Escolha 4 acompanhamentos.', [ft('est-calabresa', 180), ft('est-arroz-feijao', 350)]],
    ['prod-alm-linguica-mineira', 'Linguiça Mineira (Almoço)', 27.9, 'Linguiça artesanal mineira grelhada, suculenta e saborosa. Escolha 4 acompanhamentos.', [ft('est-linguica-mineira', 200), ft('est-arroz-feijao', 350)]],
    ['prod-alm-peixe-grelhado', 'Filé de Peixe Grelhado', 31.9, 'Grelhado na chapa com tempero da casa. Escolha 4 acompanhamentos.', [ft('est-file-peixe', 200), ft('est-arroz-feijao', 350)]],
    ['prod-alm-peixe-milanesa', 'Filé de Peixe à Milanesa', 34.9, 'Empanado e dourado, crocante por fora e macio por dentro. Escolha 4 acompanhamentos.', [ft('est-file-peixe', 200), ft('est-arroz-feijao', 350)]],
    ['prod-alm-frango-grelhado', 'Filé de Frango Grelhado', 22.9, 'Grelhado na chapa com tempero da casa. Escolha 4 acompanhamentos.', [ft('est-file-frango', 200), ft('est-arroz-feijao', 350)]],
    ['prod-alm-frango-milanesa', 'Filé de Frango à Milanesa', 25.9, 'Empanado e dourado, crocante por fora e macio por dentro. Escolha 4 acompanhamentos.', [ft('est-file-frango', 200), ft('est-arroz-feijao', 350)]],
    ['prod-alm-frango-parmegiana', 'Filé de Frango à Parmegiana', 27.9, 'Empanado, molho de tomate, queijo derretido e orégano. Escolha 4 acompanhamentos.', [ft('est-file-frango', 200), ft('est-molho-tomate', 80), ft('est-mussarela', 80), ft('est-arroz-feijao', 350)]],
    ['prod-alm-contra-acebolado', 'Contra Filé Acebolado (Almoço)', 35.9, 'Fatias suculentas com cebolas douradas na chapa. Escolha 4 acompanhamentos.', [ft('est-contra-file', 220), ft('est-arroz-feijao', 350)], true, 'Carne Nobre'],
    ['prod-alm-contra-cavalo', 'Contra Filé à Cavalo', 38.9, 'Grelhado com ovo frito por cima. Escolha 4 acompanhamentos.', [ft('est-contra-file', 220), ft('est-ovo', 1), ft('est-arroz-feijao', 350)]],
    ['prod-alm-almondega', 'Almôndega ao Molho da Casa', 21.9, 'Almôndegas macias em molho de tomate caseiro. Escolha 4 acompanhamentos.', [ft('est-almondega', 200), ft('est-molho-tomate', 90), ft('est-arroz-feijao', 350)]],
    ['prod-alm-omelete-queijo', 'Omelete de Queijo', 22.9, 'Omelete fofinho recheado com queijo derretido. Escolha 4 acompanhamentos.', [ft('est-ovo', 3), ft('est-mussarela', 80), ft('est-arroz-feijao', 350)]],
    ['prod-alm-picanha-suina', 'Picanha Suína', 28.9, 'Cortes grelhados, macios e com crosta dourada. Escolha 4 acompanhamentos.', [ft('est-picanha-suina', 220), ft('est-arroz-feijao', 350)]],
    ['prod-alm-churrasco-misto', 'Churrasco Misto (Almoço)', 36.9, 'Contra filé, frango e linguiça mineira na brasa. Escolha 4 acompanhamentos.', [ft('est-contra-file', 120), ft('est-file-frango', 100), ft('est-linguica-mineira', 100), ft('est-arroz-feijao', 350)]],
  ];
  for (const [id, nome, preco, descricao, ficha, destaque, selo] of almocos) {
    add({
      id,
      nome,
      categoriaId: 'cat-almoco',
      descricao,
      preco,
      setorId: cozinhaSetorId,
      tempoPreparoMin: 18,
      destaqueDigital: Boolean(destaque),
      seloDigital: selo || '',
      gruposAdicionais: GRUPOS_ALMOCO,
      fichaTecnica: ficha,
    });
  }

  // =========================================================================
  // 5. YAKISOBAS & HARUMAKIS (Setor Japonês)
  // =========================================================================
  const yakisobas = [
    ['prod-yak-legumes', 'Yakisoba de Legumes', 21.9, 32.99, [ft('est-macarrao-yakisoba', 180), ft('est-legumes-yakisoba', 180)]],
    ['prod-yak-calabresa', 'Yakisoba de Calabresa', 21.9, 35.99, [ft('est-macarrao-yakisoba', 180), ft('est-legumes-yakisoba', 140), ft('est-calabresa', 120)]],
    ['prod-yak-bacon', 'Yakisoba de Bacon', 21.9, 35.99, [ft('est-macarrao-yakisoba', 180), ft('est-legumes-yakisoba', 140), ft('est-bacon', 100)]],
    ['prod-yak-frango', 'Yakisoba de Frango', 22.9, 36.99, [ft('est-macarrao-yakisoba', 180), ft('est-legumes-yakisoba', 140), ft('est-file-frango', 120)]],
    ['prod-yak-frango-bacon', 'Yakisoba de Frango c/ Bacon', 23.9, 37.99, [ft('est-macarrao-yakisoba', 180), ft('est-legumes-yakisoba', 140), ft('est-file-frango', 100), ft('est-bacon', 70)]],
    ['prod-yak-carne', 'Yakisoba de Carne', 24.99, 38.99, [ft('est-macarrao-yakisoba', 180), ft('est-legumes-yakisoba', 140), ft('est-contra-file', 120)]],
    ['prod-yak-linguica-mineira', 'Yakisoba de Linguiça Mineira', 25.99, 39.99, [ft('est-macarrao-yakisoba', 180), ft('est-legumes-yakisoba', 140), ft('est-linguica-mineira', 120)]],
    ['prod-yak-camarao', 'Yakisoba de Camarão', 25.99, 39.99, [ft('est-macarrao-yakisoba', 180), ft('est-legumes-yakisoba', 140), ft('est-camarao', 110)]],
    ['prod-yak-salmao', 'Yakisoba de Salmão', 26.99, 39.99, [ft('est-macarrao-yakisoba', 180), ft('est-legumes-yakisoba', 140), ft('est-salmao', 110)]],
    ['prod-yak-carne-frango', 'Yakisoba de Carne e Frango', 28.99, 39.99, [ft('est-macarrao-yakisoba', 180), ft('est-legumes-yakisoba', 140), ft('est-contra-file', 80), ft('est-file-frango', 80)]],
    ['prod-yak-coracao', 'Yakisoba de Coração', 28.99, 39.99, [ft('est-macarrao-yakisoba', 180), ft('est-legumes-yakisoba', 140), ft('est-coracao', 120)]],
    ['prod-yak-misto-especial', 'Yakisoba de Carne, Frango e Camarão', 32.0, 49.99, [ft('est-macarrao-yakisoba', 180), ft('est-legumes-yakisoba', 140), ft('est-contra-file', 70), ft('est-file-frango', 70), ft('est-camarao', 70)], true, 'Especial'],
  ];
  for (const [id, nome, p400, p800, ficha, destaque, selo] of yakisobas) {
    add({
      id,
      nome,
      categoriaId: 'cat-yakisobas',
      descricao: 'Yakisoba preparado na hora com ingredientes frescos. Escolha 400g ou 800g.',
      preco: p400,
      setorId: japonesSetorId,
      tempoPreparoMin: 16,
      destaqueDigital: Boolean(destaque),
      seloDigital: selo || '',
      variacoes: [
        { id: `${id}-400g`, nome: '400g', preco: p400, custo: Number((p400 * 0.35).toFixed(2)) },
        { id: `${id}-800g`, nome: '800g', preco: p800, custo: Number((p800 * 0.35).toFixed(2)) },
      ],
      fichaTecnica: ficha,
    });
  }

  const harumakisSalgados = [
    ['prod-har-sal-legumes', 'Harumaki Legumes', 9.0, [ft('est-massa-harumaki', 1), ft('est-legumes-yakisoba', 60)]],
    ['prod-har-sal-legumes-cat', 'Harumaki Legumes c/ Catupiry', 10.0, [ft('est-massa-harumaki', 1), ft('est-legumes-yakisoba', 50), ft('est-catupiry', 30)]],
    ['prod-har-sal-carne-leg', 'Harumaki Carne c/ Legumes', 12.0, [ft('est-massa-harumaki', 1), ft('est-contra-file', 50), ft('est-legumes-yakisoba', 40)]],
    ['prod-har-sal-queijo', 'Harumaki Queijo', 9.0, [ft('est-massa-harumaki', 1), ft('est-mussarela', 60)]],
    ['prod-har-sal-queijo-cat', 'Harumaki Queijo c/ Catupiry', 10.0, [ft('est-massa-harumaki', 1), ft('est-mussarela', 45), ft('est-catupiry', 30)]],
    ['prod-har-sal-queijo-pres', 'Harumaki Queijo e Presunto', 10.0, [ft('est-massa-harumaki', 1), ft('est-mussarela', 40), ft('est-presunto', 40)]],
    ['prod-har-sal-qp-cat', 'Harumaki Queijo e Presunto c/ Catupiry', 11.0, [ft('est-massa-harumaki', 1), ft('est-mussarela', 35), ft('est-presunto', 35), ft('est-catupiry', 25)]],
    ['prod-har-sal-frango-cat', 'Harumaki Frango c/ Catupiry', 11.0, [ft('est-massa-harumaki', 1), ft('est-file-frango', 55), ft('est-catupiry', 30)]],
    ['prod-har-sal-camarao-cat', 'Harumaki Camarão c/ Catupiry', 13.0, [ft('est-massa-harumaki', 1), ft('est-camarao', 50), ft('est-catupiry', 30)]],
    ['prod-har-sal-camarao-cc', 'Harumaki Camarão c/ Cream Cheese', 13.0, [ft('est-massa-harumaki', 1), ft('est-camarao', 50), ft('est-cream-cheese', 30)]],
    ['prod-har-sal-salmao-cat', 'Harumaki Salmão c/ Catupiry', 13.0, [ft('est-massa-harumaki', 1), ft('est-salmao', 50), ft('est-catupiry', 30)]],
    ['prod-har-sal-salmao-cc', 'Harumaki Salmão c/ Cream Cheese', 13.0, [ft('est-massa-harumaki', 1), ft('est-salmao', 50), ft('est-cream-cheese', 30)]],
  ];
  for (const [id, nome, preco, ficha] of harumakisSalgados) {
    add({
      id,
      nome,
      categoriaId: 'cat-harumakis',
      descricao: 'Harumaki salgado crocante feito com ingredientes frescos.',
      preco,
      setorId: japonesSetorId,
      tempoPreparoMin: 10,
      fichaTecnica: ficha,
    });
  }

  const harumakisDoces = [
    ['prod-har-doc-beijinho', 'Harumaki Beijinho de Coco', 8.0, 'Harumaki doce recheado com beijinho de coco.'],
    ['prod-har-doc-brigadeiro', 'Harumaki Brigadeiro', 9.0, 'Harumaki doce recheado com brigadeiro cremoso.'],
    ['prod-har-doc-romeu', 'Harumaki Romeu e Julieta', 10.0, 'Harumaki doce de queijo com goiabada.'],
    ['prod-har-doc-doce-leite', 'Harumaki Doce de Leite', 10.0, 'Harumaki doce recheado com doce de leite.'],
    ['prod-har-doc-chocolate', 'Harumaki Chocolate', 10.0, 'Harumaki doce recheado com chocolate.'],
    ['prod-har-doc-choc-branco', 'Harumaki Chocolate Branco', 10.0, 'Harumaki doce recheado com chocolate branco.'],
    ['prod-har-doc-choc-duo', 'Harumaki Chocolate Duo', 11.0, 'Harumaki doce com chocolate ao leite e chocolate branco.'],
    ['prod-har-doc-nutella', 'Harumaki Nutella', 12.0, 'Harumaki doce recheado com Nutella.'],
    ['prod-har-doc-sensacao', 'Harumaki Sensação', 13.0, 'Harumaki doce de chocolate com morango.'],
    ['prod-har-doc-nutella-morango', 'Harumaki Nutella c/ Morango', 13.0, 'Harumaki doce de Nutella com morango fresco.'],
    ['prod-har-doc-nutella-banana', 'Harumaki Nutella c/ Banana', 13.0, 'Harumaki doce de Nutella com banana.'],
    ['prod-har-doc-banana-nevada', 'Harumaki Banana Nevada', 13.0, 'Banana, doce de leite e chocolate branco.'],
  ];
  for (const [id, nome, preco, descricao] of harumakisDoces) {
    add({
      id,
      nome,
      categoriaId: 'cat-harumakis',
      descricao,
      preco,
      setorId: japonesSetorId,
      tempoPreparoMin: 10,
      fichaTecnica: [ft('est-massa-harumaki', 1), ft('est-chocolate-doces', 55)],
    });
  }

  // =========================================================================
  // 6. JAPONÊS COMBINADOS, TEMAKIS E JOES (Setor Japonês)
  // =========================================================================
  const combinados = [
    ['prod-cmb-01-combinho', '01 - Combinho', 38.99, '1 Yakisoba Carne, 6 Hots Filadélfia, 1 Coca lata.', [ft('est-macarrao-yakisoba', 150), ft('est-contra-file', 90), ft('est-salmao', 60), ft('est-arroz-shari', 100), ft('est-refri-lata', 1)]],
    ['prod-cmb-02-skin', '02 - Comb. Skin', 45.0, '12 Hot Skin, 12 Mak. Skin, 01 Temaki Skin.', [ft('est-salmao', 140), ft('est-arroz-shari', 260), ft('est-nori', 4)]],
    ['prod-cmb-03-24pecas', '03 - Combinado 24 Peças', 52.0, '03 Sashimis Salmão, 03 Sashimis Atum, 03 Mak. Salmão, 03 Mak. Camarão, 06 Hot Salmão, 06 Hot Camarão.', [ft('est-salmao', 140), ft('est-atum', 70), ft('est-camarao', 90), ft('est-arroz-shari', 200), ft('est-nori', 3)]],
    ['prod-cmb-04-ice-hot', '04 - Combo Ice Hot', 54.99, '1 Temaki, 6 Makimonos, 6 Hots, 1 Rolinho doce (Exceto unidades sem arroz).', [ft('est-salmao', 160), ft('est-arroz-shari', 220), ft('est-nori', 3), ft('est-massa-harumaki', 1)]],
    ['prod-cmb-05-hots', '05 - Combo Hots (36 hots)', 49.9, '12 Hots Skin, 12 Hots Atum, 12 Hots Salmão (Total: 36 hots).', [ft('est-salmao', 150), ft('est-atum', 100), ft('est-arroz-shari', 300), ft('est-farinha-panko', 120)]],
    ['prod-cmb-06-so-salmao', '06 - Combo Só Salmão (27 peças)', 59.99, '3 Sashimi Salmão, 3 Bolinho de Salmão, 3 Joe Salmão, 6 Makimono Salmão, 12 Hot Salmão (Total: 27 peças).', [ft('est-salmao', 280), ft('est-arroz-shari', 220), ft('est-nori', 3), ft('est-cream-cheese', 50)], true, 'Sushi Bar'],
    ['prod-cmb-07-vale-pena', '07 - Combo Vale a Pena Comer de Novo (44 peças)', 84.99, '4 Sashimi Salmão, 4 Sushi Salmão, 6 Makimono Skin, 6 Makimono Camarão, 12 Hots Salmão, 12 Hots Camarão (Total: 44 peças).', [ft('est-salmao', 280), ft('est-camarao', 160), ft('est-arroz-shari', 340), ft('est-nori', 5)]],
    ['prod-cmb-08-para-2', '08 - Comb. Para 2', 89.0, '02 Temakis da sua escolha, 06 Mak. Salmão, 12 Mak Camarão, 06 Hot Salmão, 06 Hot Skin.', [ft('est-salmao', 260), ft('est-camarao', 150), ft('est-arroz-shari', 380), ft('est-nori', 6)], true, 'Para 2'],
    ['prod-cmb-09-75pecas', '09 - Combinado 75 Peças', 162.0, '05 Sashimis Salmão, 05 Sashimis Atum, 03 Sushi Salmão, 03 Sushi Camarão, 03 Sushi Skin, 06 Mak. Salmão, 06 Mak. Camarão, 06 Mak. Kani, 12 Hot Salmão, 12 Hot Camarão, 12 Hot Atum, 02 Joe Salmão.', [ft('est-salmao', 420), ft('est-atum', 200), ft('est-camarao', 220), ft('est-kani', 80), ft('est-arroz-shari', 550), ft('est-nori', 8)], true, '75 Peças'],
  ];
  for (const [id, nome, preco, descricao, ficha, destaque, selo] of combinados) {
    add({
      id,
      nome,
      categoriaId: 'cat-combinados',
      descricao,
      preco,
      setorId: japonesSetorId,
      tempoPreparoMin: 20,
      destaqueDigital: Boolean(destaque),
      seloDigital: selo || '',
      fichaTecnica: ficha,
    });
  }

  const temakis = [
    ['prod-tmk-skin', 'Temaki Skin', 17.0, [ft('est-salmao', 70), ft('est-arroz-shari', 90), ft('est-nori', 1)]],
    ['prod-tmk-atum', 'Temaki Atum', 17.0, [ft('est-atum', 90), ft('est-arroz-shari', 90), ft('est-nori', 1)]],
    ['prod-tmk-california', 'Temaki Califórnia', 19.0, [ft('est-kani', 70), ft('est-pepino', 40), ft('est-arroz-shari', 90), ft('est-nori', 1)]],
    ['prod-tmk-salmao', 'Temaki Salmão', 25.0, [ft('est-salmao', 110), ft('est-arroz-shari', 90), ft('est-nori', 1)]],
    ['prod-tmk-filadelfia', 'Temaki Filadélfia', 27.0, [ft('est-salmao', 110), ft('est-cream-cheese', 35), ft('est-arroz-shari', 90), ft('est-nori', 1)]],
    ['prod-tmk-camarao', 'Temaki Camarão', 27.0, [ft('est-camarao', 100), ft('est-cream-cheese', 30), ft('est-arroz-shari', 90), ft('est-nori', 1)]],
    ['prod-tmk-haddock', 'Temaki Haddock', 30.0, [ft('est-haddock', 100), ft('est-arroz-shari', 90), ft('est-nori', 1)]],
    ['prod-tmk-mix', 'Temaki Mix (Salmão + Camarão)', 32.0, [ft('est-salmao', 70), ft('est-camarao', 70), ft('est-arroz-shari', 90), ft('est-nori', 1)]],
    ['prod-tmk-filadelfia-sem-arroz', 'Temaki Filadélfia S/ Arroz', 36.0, [ft('est-salmao', 170), ft('est-cream-cheese', 45), ft('est-nori', 1)]],
    ['prod-tmk-mix-sem-arroz', 'Temaki Mix S/ Arroz', 39.0, [ft('est-salmao', 110), ft('est-camarao', 100), ft('est-cream-cheese', 40), ft('est-nori', 1)]],
  ];
  for (const [id, nome, preco, ficha] of temakis) {
    add({
      id,
      nome,
      categoriaId: 'cat-temakis',
      descricao: 'Temaki servido na opção Cru ou Frito.',
      preco,
      setorId: japonesSetorId,
      tempoPreparoMin: 10,
      gruposAdicionais: GRUPOS_TEMAKI,
      fichaTecnica: ficha,
    });
  }

  const joes = [
    ['prod-joe-salmao', 'Joe Salmão (2 un)', 11.0, [ft('est-salmao', 60), ft('est-arroz-shari', 35), ft('est-cream-cheese', 20)]],
    ['prod-joe-camarao', 'Joe Camarão (2 un)', 13.0, [ft('est-salmao', 45), ft('est-camarao', 35), ft('est-arroz-shari', 35), ft('est-cream-cheese', 20)]],
    ['prod-joe-geleia-pimenta', 'Joe Geleia de Pimenta (2 un)', 13.0, [ft('est-salmao', 60), ft('est-arroz-shari', 35), ft('est-cream-cheese', 20), ft('est-molho', 15)]],
    ['prod-joe-frutas-vermelhas', 'Joe Frutas Vermelhas (2 un)', 13.0, [ft('est-salmao', 60), ft('est-arroz-shari', 35), ft('est-cream-cheese', 20), ft('est-molho', 15)]],
    ['prod-joe-pepino-salmao', 'Joe Pepino com Salmão (2 un)', 13.0, [ft('est-salmao', 60), ft('est-pepino', 35), ft('est-cream-cheese', 20)]],
    ['prod-joe-goiabada-nutella', 'Joe Goiabada com Nutella (2 un)', 14.0, [ft('est-salmao', 55), ft('est-arroz-shari', 35), ft('est-chocolate-doces', 25)]],
    ['prod-joe-salmao-macaricado', 'Joe Salmão Maçaricado (2 un)', 14.0, [ft('est-salmao', 65), ft('est-arroz-shari', 35), ft('est-cream-cheese', 20)]],
  ];
  for (const [id, nome, preco, ficha] of joes) {
    add({
      id,
      nome,
      categoriaId: 'cat-joes',
      descricao: 'Porção com 2 unidades.',
      preco,
      setorId: japonesSetorId,
      tempoPreparoMin: 10,
      fichaTecnica: ficha,
    });
  }

  // =========================================================================
  // 7. COMIDA JAPONESA (Entradas, Sushi, Sashimi, Makimonos, Hot Filadélfia)
  // =========================================================================
  const entradasJapa = [
    ['prod-jap-ent-sunomono', 'Sunomono', 14.0, 'Salada agridoce de pepino japonês com gergelim.', [ft('est-pepino', 180)]],
    ['prod-jap-ent-sunomono-kani', 'Sunomono Kani', 18.0, 'Pepino japonês agridoce com kani.', [ft('est-pepino', 160), ft('est-kani', 60)]],
    ['prod-jap-ent-sunomono-esp', 'Sunomono Especial', 22.0, 'Pepino, Kani e Camarão.', [ft('est-pepino', 150), ft('est-kani', 50), ft('est-camarao', 70)]],
    ['prod-jap-ent-tataki', 'Tataki Salmão', 32.0, 'Cubos de salmão fresco temperados ao estilo japonês.', [ft('est-salmao', 160)]],
    ['prod-jap-ent-ceviche', 'Ceviche', 36.0, 'Peixes frescos marinados no limão e temperos especiais.', [ft('est-salmao', 100), ft('est-peixe-branco', 100)]],
    ['prod-jap-ent-carpaccio', 'Carpaccio Salmão', 36.0, 'Lâmina de Salmão, Molho de ervas, Azeite trufado.', [ft('est-salmao', 160), ft('est-molho', 35)]],
  ];
  for (const [id, nome, preco, descricao, ficha] of entradasJapa) {
    add({
      id,
      nome,
      categoriaId: 'cat-entradas-japa',
      descricao,
      preco,
      setorId: japonesSetorId,
      tempoPreparoMin: 10,
      fichaTecnica: ficha,
    });
  }

  const sushis = [
    ['prod-sus-kani', 'Sushi Kani (5 un)', 13.0, [ft('est-kani', 60), ft('est-arroz-shari', 100)]],
    ['prod-sus-skin', 'Sushi Skin (5 un)', 14.0, [ft('est-salmao', 50), ft('est-arroz-shari', 100)]],
    ['prod-sus-atum', 'Sushi Atum (5 un)', 15.0, [ft('est-atum', 75), ft('est-arroz-shari', 100)]],
    ['prod-sus-peixe-branco', 'Sushi Peixe Branco (5 un)', 15.0, [ft('est-peixe-branco', 75), ft('est-arroz-shari', 100)]],
    ['prod-sus-camarao', 'Sushi Camarão (5 un)', 16.0, [ft('est-camarao', 75), ft('est-arroz-shari', 100)]],
    ['prod-sus-salmao', 'Sushi Salmão (5 un)', 16.0, [ft('est-salmao', 80), ft('est-arroz-shari', 100)]],
    ['prod-sus-salmao-mac', 'Sushi Salmão Maçaricado (5 un)', 18.0, [ft('est-salmao', 85), ft('est-arroz-shari', 100)]],
    ['prod-sus-haddock', 'Sushi Haddock (5 un)', 19.0, [ft('est-haddock', 80), ft('est-arroz-shari', 100)]],
  ];
  for (const [id, nome, preco, ficha] of sushis) {
    add({
      id,
      nome,
      categoriaId: 'cat-sushi-sashimi',
      descricao: 'Sushi tradicional — porção com 5 unidades.',
      preco,
      setorId: japonesSetorId,
      tempoPreparoMin: 10,
      fichaTecnica: ficha,
    });
  }

  const sashimis = [
    ['prod-sas-kani', 'Sashimi Kani (5 un)', 14.0, [ft('est-kani', 80)]],
    ['prod-sas-atum', 'Sashimi Atum (5 un)', 17.0, [ft('est-atum', 100)]],
    ['prod-sas-peixe-branco', 'Sashimi Peixe Branco (5 un)', 19.0, [ft('est-peixe-branco', 100)]],
    ['prod-sas-salmao', 'Sashimi Salmão (5 un)', 22.0, [ft('est-salmao', 100)]],
    ['prod-sas-salmao-mac', 'Sashimi Salmão Maçaricado (5 un)', 26.0, [ft('est-salmao', 110)]],
    ['prod-sas-haddock', 'Sashimi Haddock (5 un)', 27.0, [ft('est-haddock', 100)]],
  ];
  for (const [id, nome, preco, ficha] of sashimis) {
    add({
      id,
      nome,
      categoriaId: 'cat-sushi-sashimi',
      descricao: 'Lâminas frescas — porção com 5 unidades.',
      preco,
      setorId: japonesSetorId,
      tempoPreparoMin: 10,
      fichaTecnica: ficha,
    });
  }

  const makimonos = [
    ['prod-mak-skin', 'Makimono Skin (5 un)', 9.0, [ft('est-salmao', 40), ft('est-arroz-shari', 70), ft('est-nori', 1)]],
    ['prod-mak-kani', 'Makimono Kani (5 un)', 10.0, [ft('est-kani', 45), ft('est-arroz-shari', 70), ft('est-nori', 1)]],
    ['prod-mak-atum', 'Makimono Atum (5 un)', 10.0, [ft('est-atum', 55), ft('est-arroz-shari', 70), ft('est-nori', 1)]],
    ['prod-mak-california', 'Makimono Califórnia (5 un)', 11.0, [ft('est-kani', 40), ft('est-pepino', 30), ft('est-arroz-shari', 70), ft('est-nori', 1)]],
    ['prod-mak-peixe-branco', 'Makimono Peixe Branco (5 un)', 12.0, [ft('est-peixe-branco', 55), ft('est-arroz-shari', 70), ft('est-nori', 1)]],
    ['prod-mak-camarao', 'Makimono Camarão (5 un)', 12.0, [ft('est-camarao', 55), ft('est-arroz-shari', 70), ft('est-nori', 1)]],
    ['prod-mak-salmao', 'Makimono Salmão (5 un)', 12.0, [ft('est-salmao', 60), ft('est-arroz-shari', 70), ft('est-nori', 1)]],
    ['prod-mak-uramaki', 'Uramaki (Atum ou Salmão) (5 un)', 12.0, [ft('est-salmao', 60), ft('est-arroz-shari', 75), ft('est-nori', 1)]],
    ['prod-mak-nutella-morango', 'Makimono Nutella c/ Morango (5 un)', 13.0, [ft('est-chocolate-doces', 45), ft('est-arroz-shari', 65), ft('est-nori', 1)]],
  ];
  for (const [id, nome, preco, ficha] of makimonos) {
    const gruposAdicionais =
      id === 'prod-mak-uramaki'
        ? [
            {
              id: 'grp-uramaki-recheio',
              nome: 'Escolha o peixe',
              obrigatorio: false,
              min: 0,
              max: 1,
              opcoes: [
                { id: 'ura-salmao', nome: 'Salmão', preco: 0 },
                { id: 'ura-atum', nome: 'Atum', preco: 0 },
              ],
            },
          ]
        : [];
    add({
      id,
      nome,
      categoriaId: 'cat-makimonos-hots',
      descricao: 'Porção com 5 unidades.',
      preco,
      setorId: japonesSetorId,
      tempoPreparoMin: 10,
      gruposAdicionais,
      fichaTecnica: ficha,
    });
  }

  const hotFiladelfia = [
    ['prod-hot-skin', 'Hot Filadélfia Skin (5 und)', 8.0, [ft('est-salmao', 45), ft('est-arroz-shari', 75), ft('est-farinha-panko', 30)]],
    ['prod-hot-atum', 'Hot Filadélfia Atum (5 und)', 8.0, [ft('est-atum', 55), ft('est-arroz-shari', 75), ft('est-farinha-panko', 30)]],
    ['prod-hot-camarao', 'Hot Filadélfia Camarão (5 und)', 12.0, [ft('est-camarao', 55), ft('est-cream-cheese', 25), ft('est-arroz-shari', 75), ft('est-farinha-panko', 30)]],
    ['prod-hot-salmao', 'Hot Filadélfia Salmão (5 und)', 12.0, [ft('est-salmao', 60), ft('est-cream-cheese', 25), ft('est-arroz-shari', 75), ft('est-farinha-panko', 30)]],
    ['prod-hot-bolls', 'Hot Bolls (3 und)', 13.0, [ft('est-salmao', 75), ft('est-cream-cheese', 30), ft('est-farinha-panko', 35)]],
    ['prod-hot-haru-hot', 'Haru Hot (6 und)', 16.0, [ft('est-massa-harumaki', 1), ft('est-salmao', 80), ft('est-cream-cheese', 35)]],
    ['prod-hot-salmao-sem-arroz', 'Hot Filadélfia Salmão s/ Arroz (10 und)', 30.0, [ft('est-salmao', 160), ft('est-cream-cheese', 50), ft('est-farinha-panko', 50)]],
    ['prod-hot-peixe-branco', 'Hot Filadélfia Peixe Branco (5 und)', 12.0, [ft('est-peixe-branco', 60), ft('est-cream-cheese', 25), ft('est-arroz-shari', 75), ft('est-farinha-panko', 30)]],
  ];
  for (const [id, nome, preco, ficha] of hotFiladelfia) {
    add({
      id,
      nome,
      categoriaId: 'cat-makimonos-hots',
      descricao: 'Hot crocante servido quentinho.',
      preco,
      setorId: japonesSetorId,
      tempoPreparoMin: 12,
      fichaTecnica: ficha,
    });
  }

  return list;
}
