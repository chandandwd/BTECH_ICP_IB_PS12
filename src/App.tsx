/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { AdminAuditPage, AdminSettingsPage } from './pages/admin/AdminAuditSettingsPage';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { AdminKycPage } from './pages/admin/AdminKycPage';
import { AdminPropertiesPage } from './pages/admin/AdminPropertiesPage';
import { AdminRecordSalePage } from './pages/admin/AdminRecordSalePage';
import { AdminUsersPage } from './pages/admin/AdminUsersPage';
import { AdminWithdrawalsPage } from './pages/admin/AdminWithdrawalsPage';
import { BrokerDashboardPage } from './pages/broker/BrokerDashboardPage';
import { BrokerPropertiesPage } from './pages/broker/BrokerPropertiesPage';
import { BrokerPropertyAnalyticsPage } from './pages/broker/BrokerPropertyAnalyticsPage';
import { BrokerPropertyWizardPage } from './pages/broker/BrokerPropertyWizardPage';
import { EnquiriesPage } from './pages/investor/EnquiriesPage';
import { InvestCheckoutPage } from './pages/investor/InvestCheckoutPage';
import { InvestorDashboardPage } from './pages/investor/InvestorDashboardPage';
import { InvestorKycPage } from './pages/investor/InvestorKycPage';
import { InvestorPortfolioPage } from './pages/investor/InvestorPortfolioPage';
import { InvestorWalletPage } from './pages/investor/InvestorWalletPage';
import { ApiDocsPage } from './pages/public/ApiDocsPage';
import {
  ForgotPasswordPage,
  LoginPage,
  ResetPasswordPage,
  SignupPage,
} from './pages/public/AuthPages';
import { LandingPage } from './pages/public/LandingPage';
import { MarketplacePage } from './pages/public/MarketplacePage';
import { PropertyDetailPage } from './pages/public/PropertyDetailPage';
import { SecondaryMarketPage } from './pages/public/SecondaryMarketPage';
import { ForbiddenPage, NotFoundPage, ProfilePage } from './pages/shared/SharedPages';
import { ProtectedRoute, RoleRoute } from './routes/RouteGuards';

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              {/* Public Routes */}
              <Route path="/" element={<LandingPage />} />
              <Route path="/properties" element={<MarketplacePage />} />
              <Route path="/properties/:id" element={<PropertyDetailPage />} />
              <Route path="/secondary" element={<SecondaryMarketPage />} />
              <Route path="/api-docs" element={<ApiDocsPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/signup" element={<SignupPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/reset/:token" element={<ResetPasswordPage />} />

              {/* Investor Routes */}
              <Route
                path="/investor"
                element={
                  <RoleRoute allowed={['INVESTOR']}>
                    <InvestorDashboardPage />
                  </RoleRoute>
                }
              />
              <Route
                path="/investor/portfolio"
                element={
                  <RoleRoute allowed={['INVESTOR']}>
                    <InvestorPortfolioPage />
                  </RoleRoute>
                }
              />
              <Route
                path="/investor/invest/:id"
                element={
                  <RoleRoute allowed={['INVESTOR']}>
                    <InvestCheckoutPage />
                  </RoleRoute>
                }
              />
              <Route
                path="/investor/wallet"
                element={
                  <RoleRoute allowed={['INVESTOR']}>
                    <InvestorWalletPage />
                  </RoleRoute>
                }
              />
              <Route
                path="/investor/kyc"
                element={
                  <RoleRoute allowed={['INVESTOR']}>
                    <InvestorKycPage />
                  </RoleRoute>
                }
              />
              <Route
                path="/investor/enquiries"
                element={
                  <RoleRoute allowed={['INVESTOR']}>
                    <EnquiriesPage />
                  </RoleRoute>
                }
              />

              {/* Broker Routes */}
              <Route
                path="/broker"
                element={
                  <RoleRoute allowed={['BROKER']}>
                    <BrokerDashboardPage />
                  </RoleRoute>
                }
              />
              <Route
                path="/broker/properties"
                element={
                  <RoleRoute allowed={['BROKER']}>
                    <BrokerPropertiesPage />
                  </RoleRoute>
                }
              />
              <Route
                path="/broker/properties/new"
                element={
                  <RoleRoute allowed={['BROKER']}>
                    <BrokerPropertyWizardPage />
                  </RoleRoute>
                }
              />
              <Route
                path="/broker/properties/:id/edit"
                element={
                  <RoleRoute allowed={['BROKER']}>
                    <BrokerPropertyWizardPage />
                  </RoleRoute>
                }
              />
              <Route
                path="/broker/properties/:id"
                element={
                  <RoleRoute allowed={['BROKER']}>
                    <BrokerPropertyAnalyticsPage />
                  </RoleRoute>
                }
              />
              <Route
                path="/broker/enquiries"
                element={
                  <RoleRoute allowed={['BROKER']}>
                    <EnquiriesPage />
                  </RoleRoute>
                }
              />
              <Route
                path="/broker/wallet"
                element={
                  <RoleRoute allowed={['BROKER']}>
                    <InvestorWalletPage />
                  </RoleRoute>
                }
              />

              {/* Admin Routes */}
              <Route
                path="/admin"
                element={
                  <RoleRoute allowed={['ADMIN']}>
                    <AdminDashboardPage />
                  </RoleRoute>
                }
              />
              <Route
                path="/admin/properties"
                element={
                  <RoleRoute allowed={['ADMIN']}>
                    <AdminPropertiesPage />
                  </RoleRoute>
                }
              />
              <Route
                path="/admin/properties/:id/sell"
                element={
                  <RoleRoute allowed={['ADMIN']}>
                    <AdminRecordSalePage />
                  </RoleRoute>
                }
              />
              <Route
                path="/admin/users"
                element={
                  <RoleRoute allowed={['ADMIN']}>
                    <AdminUsersPage />
                  </RoleRoute>
                }
              />
              <Route
                path="/admin/kyc"
                element={
                  <RoleRoute allowed={['ADMIN']}>
                    <AdminKycPage />
                  </RoleRoute>
                }
              />
              <Route
                path="/admin/withdrawals"
                element={
                  <RoleRoute allowed={['ADMIN']}>
                    <AdminWithdrawalsPage />
                  </RoleRoute>
                }
              />
              <Route
                path="/admin/settings"
                element={
                  <RoleRoute allowed={['ADMIN']}>
                    <AdminSettingsPage />
                  </RoleRoute>
                }
              />
              <Route
                path="/admin/audit"
                element={
                  <RoleRoute allowed={['ADMIN']}>
                    <AdminAuditPage />
                  </RoleRoute>
                }
              />

              {/* Shared Authenticated & Error Routes */}
              <Route
                path="/profile"
                element={
                  <ProtectedRoute>
                    <ProfilePage />
                  </ProtectedRoute>
                }
              />
              <Route path="/403" element={<ForbiddenPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
