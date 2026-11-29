import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './auth/AuthProvider.jsx';
import { useI18n } from './i18n/I18nProvider.jsx';
import usePreferences from './hooks/usePreferences';
import MainLayout from './layouts/MainLayout.jsx';
import AuthLayout from './layouts/AuthLayout.jsx';
import { Loader, ErrorState } from './components/StateViews.jsx';
import StartupLoader from './components/StartupLoader.jsx';
import LoginPage from './pages/LoginPage.jsx';
import SetupPage from './pages/SetupPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import AddWorkerPage from './pages/AddWorkerPage.jsx';
import EditWorkerPage from './pages/EditWorkerPage.jsx';
import WorkerDetailsPage from './pages/WorkerDetailsPage.jsx';
import CalculateSalaryPage from './pages/CalculateSalaryPage.jsx';
import CalculationHistoryPage from './pages/CalculationHistoryPage.jsx';
import CalculationDetailsPage from './pages/CalculationDetailsPage.jsx';
import AttendancePage from './pages/AttendancePage.jsx';
import SettingsPage from './pages/SettingsPage.jsx';
import NotFoundPage from './pages/NotFoundPage.jsx';
import AdminContractorsPage from './pages/AdminContractorsPage.jsx';
import AddContractorPage from './pages/AddContractorPage.jsx';

export default function App() {
  const { status, retry, user } = useAuth();
  const { t } = useI18n();
  const [prefs] = usePreferences();

  if (status === 'loading') {
    return (
      <AuthLayout>
        <StartupLoader />
      </AuthLayout>
    );
  }
  if (status === 'offline') {
    return (
      <AuthLayout>
        <ErrorState message={t('error.network')} onRetry={retry} />
      </AuthLayout>
    );
  }
  if (status === 'setup' || status === 'signedOut') {
    return <AuthLayout>{status === 'setup' ? <SetupPage /> : <LoginPage />}</AuthLayout>;
  }

  if (user?.role === 'ADMIN') {
    return (
      <Routes>
        <Route element={<MainLayout />}>
          <Route index element={<AdminContractorsPage />} />
          <Route path="contractors/new" element={<AddContractorPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    );
  }

  return (
    <Routes>
      <Route element={<MainLayout />}>
        <Route index element={<DashboardPage />} />
        <Route path="workers/new" element={<AddWorkerPage />} />
        <Route path="workers/:workerId" element={<WorkerDetailsPage />} />
        <Route path="workers/:workerId/edit" element={<EditWorkerPage />} />
        <Route path="workers/:workerId/calculate" element={<CalculateSalaryPage />} />
        <Route path="workers/:workerId/calculations" element={<CalculationHistoryPage />} />
        <Route path="calculations/:calculationId" element={<CalculationDetailsPage />} />
        <Route path="today" element={prefs.attendanceEnabled ? <AttendancePage /> : <Navigate to="/settings" replace />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
