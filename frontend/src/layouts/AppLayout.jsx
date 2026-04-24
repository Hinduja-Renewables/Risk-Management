import { Outlet } from 'react-router-dom';
import AppHeader from '../components/layout/AppHeader';
import MobileNav from '../components/layout/MobileNav';
import AppSidebar from '../components/layout/AppSidebar';

const AppLayout = () => (
  <div id="app-main-layout" className="h-full overflow-hidden bg-transparent text-enterprise-text flex flex-col">
    <AppHeader />
    <div className="flex flex-1 min-h-0 overflow-hidden">
      <AppSidebar />
      <div className="flex h-full min-w-0 flex-1 flex-col overflow-hidden">
        <MobileNav />
        <main className="mx-auto w-full flex-1 flex flex-col overflow-y-auto overscroll-contain px-4 lg:px-8 pt-0 pb-4 min-h-0">
          <Outlet />
        </main>
      </div>
    </div>
  </div>
);

export default AppLayout;
