import AppRouter from './routes/AppRouter';
import ApiErrorHandler from './components/common/ApiErrorHandler';

const App = () => (
  <>
    <ApiErrorHandler />
    <AppRouter />
  </>
);

export default App;
