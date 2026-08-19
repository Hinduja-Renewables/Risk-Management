import { Outlet } from 'react-router-dom';
import AppHeader from '../components/layout/AppHeader';
import MobileNav from '../components/layout/MobileNav';
import AppSidebar from '../components/layout/AppSidebar';
import LegalFooterSection from '../components/layout/LegalFooterSection';

const AppLayout = () => (
  <div id="app-main-layout" className="min-h-screen bg-transparent text-enterprise-text flex flex-col">
    <AppHeader />
    <AppSidebar />
    <div className="flex min-w-0 flex-1 flex-col lg:pl-20 pb-12">
      <MobileNav />
      <main className="mx-auto w-full flex-1 flex flex-col px-4 lg:px-8 pt-0 pb-4">
        <Outlet />
      </main>
    </div>
    <LegalFooterSection />
  </div>
);

export default AppLayout;
