import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { ThemeProvider } from './context/ThemeContext';
import { NotificationProvider } from './context/NotificationContext';
import AppLayout from './components/layout/AppLayout';
import SessionWarningModal from './components/SessionWarningModal';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import ProfilePage from './pages/ProfilePage';
import WalletsPage from './pages/WalletsPage';
import TradesPage from './pages/TradesPage';
import P2PTradesPage from './pages/P2PTradesPage';
import LedgerPage from './pages/LedgerPage';
import RatesPage from './pages/RatesPage';
import AdminPage from './pages/AdminPage';
import SendPage from './pages/SendPage';

import FraudAdminPage from './pages/FraudAdminPage';
import ScheduledTransfersPage from './pages/ScheduledTransfersPage';

function ProtectedRoute({ children }) {
  const { isAuthenticated } = useAuth();
  return isAuthenticated ? children : <Navigate to="/login" replace />;
}

function AdminRoute({ children }) {
  const { isAuthenticated, isAdmin } = useAuth();
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (!isAdmin) return <Navigate to="/" replace />;
  return children;
}

function PublicRoute({ children }) {
  const { isAuthenticated } = useAuth();
  return isAuthenticated ? <Navigate to="/" replace /> : children;
}

function AppRoutes() {
  const { isAuthenticated, logout } = useAuth();
  return (
    <>
      {isAuthenticated && <SessionWarningModal onLogout={logout} />}
      <Routes>
        <Route path="/login" element={<PublicRoute><LoginPage /></PublicRoute>} />
        <Route element={<ProtectedRoute><AppLayout /></ProtectedRoute>}>
          <Route index element={<DashboardPage />} />
          <Route path="profile" element={<ProfilePage />} />
          <Route path="wallets" element={<WalletsPage />} />
          <Route path="send" element={<SendPage />} />
          <Route path="trades" element={<TradesPage />} />
          <Route path="scheduled-transfers" element={<ScheduledTransfersPage />} />
          <Route path="p2p" element={<P2PTradesPage />} />
          <Route path="ledger" element={<LedgerPage />} />
          <Route path="rates" element={<RatesPage />} />
          <Route path="admin" element={<AdminRoute><AdminPage /></AdminRoute>} />
          <Route path="admin/fraud" element={<AdminRoute><FraudAdminPage /></AdminRoute>} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ThemeProvider>
        <AuthProvider>
          <ToastProvider>
            <NotificationProvider>
              <AppRoutes />
            </NotificationProvider>
          </ToastProvider>
        </AuthProvider>
      </ThemeProvider>
    </BrowserRouter>
  );
}
