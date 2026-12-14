import { Outlet } from 'react-router-dom';
import AppHeader from '../components/layout/AppHeader';
import MobileNav from '../components/layout/MobileNav';
import AppSidebar from '../components/layout/AppSidebar';
import LegalFooterSection from '../components/layout/LegalFooterSection';
import { usePortfolio } from '../contexts/PortfolioContext';

// App-shell layout: the shell is exactly one viewport tall and only the middle
// section scrolls. Header and mobile nav are normal flow items, so they stay
// on screen without `position: fixed` -- which is unreliable here because the
// root element carries `zoom: 80%`, and zoom breaks fixed positioning against
// the visual viewport on mobile browsers.
const AppLayout = () => {
  const { key: portfolioKey } = usePortfolio();
  return (
  <div
    id="app-main-layout"
    // Height compensates for the root `zoom` (see --app-zoom in index.css):
    // 100dvh would only cover --app-zoom of the screen once scaled.
    style={{ height: 'calc(100dvh / var(--app-zoom, 1))' }}
    className="overflow-hidden bg-transparent text-enterprise-text flex flex-col"
  >
    <AppHeader />
    <AppSidebar />
    <div className="flex-1 min-h-0 overflow-y-auto flex min-w-0 flex-col lg:pl-14 lg:pb-12">
      <main className="mx-auto w-full flex-1 min-h-0 flex flex-col px-4 lg:px-8 pt-0 pb-4">
        {/* Remount on portfolio switch so every page refetches with the new selection. */}
        <Outlet key={portfolioKey} />
      </main>
    </div>
    <MobileNav />
    <LegalFooterSection />
  </div>
  );
};

export default AppLayout;
