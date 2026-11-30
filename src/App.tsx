import { useEffect, useState } from 'react';
import { AppProvider, useApp } from './store/AppContext';
import { Splash } from './components/Splash';
import { Layout } from './components/Layout';
import { Login } from './components/Login';
import { Dashboard } from './pages/Dashboard';
import { Catalog } from './pages/Catalog';
import { Quotes } from './pages/Quotes';
import { Purchases } from './pages/Purchases';
import { Workshop } from './pages/Workshop';
import { Sales } from './pages/Sales';
import { Admin } from './pages/Admin';

function Root() {
  const { cargando, usuario, page } = useApp();
  const [splashListo, setSplashListo] = useState(false);

  useEffect(() => {
    const id = window.setTimeout(() => setSplashListo(true), 1800);
    return () => window.clearTimeout(id);
  }, []);

  if (cargando || !splashListo) return <Splash />;

  if (!usuario) return <Login />;

  return (
    <Layout>
      {page === 'inicio' && <Dashboard />}
      {page === 'catalogo' && <Catalog />}
      {page === 'cotizador' && <Quotes />}
      {page === 'compras' && <Purchases />}
      {page === 'taller' && <Workshop />}
      {page === 'ventas' && <Sales />}
      {page === 'admin' && <Admin />}
    </Layout>
  );
}

export default function App() {
  return (
    <AppProvider>
      <Root />
    </AppProvider>
  );
}
