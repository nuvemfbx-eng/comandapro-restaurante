export const ALL_PERMISSIONS = [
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
  'impressoras_gerenciar',
  'impressao_reimprimir',
  'relatorios_ver',
  'delivery_gerenciar',
  'clientes_gerenciar',
  'usuarios_gerenciar',
  'configuracoes_gerenciar',
];

function buildMap(enabledList) {
  const set = new Set(enabledList);
  const map = {};
  for (const key of ALL_PERMISSIONS) {
    map[key] = set.has(key);
  }
  return map;
}

export const ROLE_DEFAULT_PERMISSIONS = {
  ADMIN: buildMap(ALL_PERMISSIONS),
  GERENTE: buildMap([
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
  GARCOM: buildMap([
    'mesas_ver_todas',
    'garcom_lancar_pedido',
  ]),
  CAIXA: buildMap([
    'mesas_ver_todas',
    'caixa_operar',
    'caixa_desconto',
    'caixa_sangria',
    'delivery_gerenciar',
    'clientes_gerenciar',
  ]),
  COZINHA: buildMap(['kds_cozinha']),
  BAR: buildMap(['kds_bar']),
};

export function getDefaultPermissionsForRole(cargo) {
  return { ...(ROLE_DEFAULT_PERMISSIONS[cargo] || ROLE_DEFAULT_PERMISSIONS.GARCOM) };
}

export function hasPermission(userDoc, permKey) {
  if (!userDoc || !userDoc.ativo) return false;
  if (userDoc.cargo === 'ADMIN') return true;
  if (userDoc.permissoes && typeof userDoc.permissoes[permKey] === 'boolean') {
    return userDoc.permissoes[permKey];
  }
  const defaults = ROLE_DEFAULT_PERMISSIONS[userDoc.cargo];
  return Boolean(defaults && defaults[permKey]);
}

export function sanitizePermissions(cargo, input) {
  const base = getDefaultPermissionsForRole(cargo);
  if (!input || typeof input !== 'object') return base;
  for (const key of ALL_PERMISSIONS) {
    if (typeof input[key] === 'boolean') {
      base[key] = input[key];
    }
  }
  return base;
}
