import AppRouter from './routes/AppRouter';
import ApiErrorHandler from './components/common/ApiErrorHandler';
import ReleaseAnnouncement from './components/common/ReleaseAnnouncement';

const App = () => (
  <>
    <ApiErrorHandler />
    <ReleaseAnnouncement />
    <AppRouter />
  </>
);

export default App;
