import React, { useEffect, useState } from 'react';
import { RestaurantProvider, useRestaurant } from './context/RestaurantContext';
import { WelcomeAuthScreen } from './components/WelcomeAuthScreen';
import { FirstAccessPasswordScreen } from './components/FirstAccessPasswordScreen';
import { AppShell, NavTab } from './components/AppShell';
import { ToastStack } from './components/ToastStack';
import { GarcomPage } from './pages/GarcomPage';
import { MesasPage } from './pages/MesasPage';
import { KdsPage } from './pages/KdsPage';
import { ImpressorasPage } from './pages/ImpressorasPage';
import { CaixaPage } from './pages/CaixaPage';
import { CardapioPage } from './pages/CardapioPage';
import { EstoquePage } from './pages/EstoquePage';
import { DashboardPage } from './pages/DashboardPage';
import { FluxoCaixaPage } from './pages/FluxoCaixaPage';
import { RelatoriosPage } from './pages/RelatoriosPage';
import { DeliveryPage } from './pages/DeliveryPage';
import { CardapioQrAdminPage, PublicQrMenuPage } from './pages/CardapioQrPage';
import { ClientesPage } from './pages/ClientesPage';
import { UsuariosPage } from './pages/UsuariosPage';
import { ConfiguracoesPage } from './pages/ConfiguracoesPage';

function getSubdomainRoute(): { openMenu: boolean; preferredTab?: NavTab } {
  if (typeof window === 'undefined') return { openMenu: true };
  const host = window.location.hostname.toLowerCase();
  const sub = host.split('.')[0];
  const params = new URLSearchParams(window.location.search);

  if (params.get('cardapio-digital') === '1' || window.location.pathname === '/cardapio-digital') {
    return { openMenu: true };
  }
  if (params.get('painel') === '1' || window.location.pathname === '/painel') {
    return { openMenu: false };
  }

  switch (sub) {
    case 'painel':
    case 'admin':
      return { openMenu: false };
    case 'garcom':
      return { openMenu: false, preferredTab: 'garcom' };
    case 'cozinha':
    case 'kds':
      return { openMenu: false, preferredTab: 'kds_cozinha' };
    case 'bar':
      return { openMenu: false, preferredTab: 'kds_bar' };
    case 'caixa':
    case 'pdv':
      return { openMenu: false, preferredTab: 'caixa' };
    case 'acompanhar':
    case 'mesas':
      return { openMenu: false, preferredTab: 'mesas' };
    default:
      return { openMenu: true };
  }
}

function MainApp() {
  const { firebaseUser, staffUser, estabelecimento, authLoading, can } = useRestaurant();

  const [qrMode, setQrMode] = useState<{ open: boolean; mesa: string }>(() => {
    const params = new URLSearchParams(window.location.search);
    const route = getSubdomainRoute();
    return {
      open: route.openMenu,
      mesa: params.get('mesa') || '',
    };
  });

  const [activeTab, setActiveTab] = useState<NavTab>('garcom');
  const [waiterMesaJump, setWaiterMesaJump] = useState<string | null>(null);
  const [initializedRoleTab, setInitializedRoleTab] = useState(false);

  // Define a tela inicial ideal respeitando o subdomínio e as permissões individuais do usuário
  useEffect(() => {
    if (!staffUser || initializedRoleTab) return;

    const preferredByRole: Record<string, NavTab> = {
      GARCOM: 'garcom',
      COZINHA: 'kds_cozinha',
      BAR: 'kds_bar',
      CAIXA: 'caixa',
      GERENTE: 'dashboard',
      ADMIN: 'garcom',
    };

    const kdsCozinhaOn = estabelecimento?.kdsCozinhaAtivo !== false;
    const kdsBarOn = estabelecimento?.kdsBarAtivo !== false;

    const tabPerms: Array<{ tab: NavTab; ok: boolean }> = [
      { tab: 'garcom', ok: can('garcom_lancar_pedido') },
      { tab: 'mesas', ok: can('mesas_ver_todas') },
      { tab: 'caixa', ok: can('caixa_operar') },
      { tab: 'kds_cozinha', ok: kdsCozinhaOn && can('kds_cozinha') },
      { tab: 'kds_bar', ok: kdsBarOn && can('kds_bar') },
      { tab: 'delivery', ok: can('delivery_gerenciar') },
      { tab: 'qrcode', ok: can('cardapio_gerenciar') },
      { tab: 'cardapio', ok: can('cardapio_gerenciar') },
      { tab: 'dashboard', ok: can('dashboard_ver') },
      { tab: 'fluxo_caixa', ok: can('relatorios_ver') },
      { tab: 'relatorios', ok: can('relatorios_ver') },
      { tab: 'estoque', ok: can('estoque_gerenciar') },
      { tab: 'impressoras', ok: can('impressoras_gerenciar') },
      { tab: 'clientes', ok: can('clientes_gerenciar') },
      { tab: 'usuarios', ok: can('usuarios_gerenciar') },
      { tab: 'configuracoes', ok: can('configuracoes_gerenciar') },
    ];

    const subRoute = getSubdomainRoute();
    const preferred = subRoute.preferredTab || preferredByRole[staffUser.cargo] || 'garcom';
    const preferredAllowed = tabPerms.find((t) => t.tab === preferred && t.ok);
    const firstAllowed = tabPerms.find((t) => t.ok);

    if (preferredAllowed) {
      setActiveTab(preferredAllowed.tab);
    } else if (firstAllowed) {
      setActiveTab(firstAllowed.tab);
    }
    setInitializedRoleTab(true);
  }, [staffUser, initializedRoleTab, can]);

  if (qrMode.open) {
    return (
      <PublicQrMenuPage
        mesaNumero={qrMode.mesa}
        onBack={() => {
          setQrMode({ open: false, mesa: '' });
          window.history.replaceState({}, '', '/?painel=1');
        }}
      />
    );
  }

  if (authLoading && firebaseUser) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAF9F7] dark:bg-[#111315]">
        <div className="text-center">
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-brand-200 border-t-brand-600" />
          <p className="mt-3 text-sm font-semibold text-slate-600 dark:text-slate-300">
            Carregando operação do restaurante...
          </p>
        </div>
      </div>
    );
  }

  if (!firebaseUser || !staffUser) {
    return (
      <>
        <WelcomeAuthScreen
          onOpenQrMenu={() => {
            setQrMode({ open: true, mesa: '' });
            window.history.replaceState({}, '', '/');
          }}
        />
        <ToastStack />
      </>
    );
  }

  if (staffUser.primeiroAcesso) {
    return (
      <>
        <FirstAccessPasswordScreen />
        <ToastStack />
      </>
    );
  }

  return (
    <>
      <AppShell activeTab={activeTab} onSelectTab={setActiveTab}>
        {activeTab === 'garcom' && (
          <GarcomPage
            initialMesaId={waiterMesaJump}
            onClearInitialMesa={() => setWaiterMesaJump(null)}
          />
        )}
        {activeTab === 'mesas' && (
          <MesasPage
            onOpenWaiterTable={(mesaId) => {
              setWaiterMesaJump(mesaId);
              setActiveTab('garcom');
            }}
            onGoToCashier={() => setActiveTab('caixa')}
          />
        )}
        {activeTab === 'kds_cozinha' && <KdsPage mode="cozinha" />}
        {activeTab === 'kds_bar' && <KdsPage mode="bar" />}
        {activeTab === 'impressoras' && <ImpressorasPage />}
        {activeTab === 'caixa' && <CaixaPage />}
        {activeTab === 'dashboard' && <DashboardPage />}
        {activeTab === 'cardapio' && (
          <CardapioPage
            onOpenDigitalMenu={() => setActiveTab('qrcode')}
            onOpenInsumos={() => setActiveTab('estoque')}
          />
        )}
        {activeTab === 'estoque' && (
          <EstoquePage onOpenCardapio={() => setActiveTab('cardapio')} />
        )}
        {activeTab === 'fluxo_caixa' && <FluxoCaixaPage />}
        {activeTab === 'relatorios' && <RelatoriosPage />}
        {activeTab === 'delivery' && <DeliveryPage />}
        {activeTab === 'qrcode' && (
          <CardapioQrAdminPage
            onOpenPublicPreview={(mesaNum) => setQrMode({ open: true, mesa: mesaNum })}
            onGoToProducts={() => setActiveTab('cardapio')}
          />
        )}
        {activeTab === 'clientes' && <ClientesPage />}
        {activeTab === 'usuarios' && <UsuariosPage />}
        {activeTab === 'configuracoes' && <ConfiguracoesPage />}
      </AppShell>
      <ToastStack />
    </>
  );
}

export default function App() {
  return (
    <RestaurantProvider>
      <MainApp />
    </RestaurantProvider>
  );
}
