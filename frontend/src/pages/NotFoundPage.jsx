import { Link } from 'react-router-dom';
import { ROUTES } from '../constants/routes';

const NotFoundPage = () => (
  <div className="flex min-h-[72vh] items-center justify-center">
    <div className="panel max-w-lg p-8 text-center">
      <p className="text-[12px] font-semibold uppercase tracking-wider text-enterprise-muted">404</p>
      <h1 className="mt-1 text-2xl font-semibold text-enterprise-text">Page not found</h1>
      <p className="mt-2 text-[12px] text-enterprise-muted">The requested route does not exist in this environment.</p>
      <Link to={ROUTES.DASHBOARD} className="btn-primary mt-4">
        Return to Dashboard
      </Link>
    </div>
  </div>
);

export default NotFoundPage;
