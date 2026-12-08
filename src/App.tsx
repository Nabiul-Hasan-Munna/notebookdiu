
import React, { useEffect } from 'react';
import {
  Routes,
  Route,
  Navigate,
  Outlet,
  useNavigate,
  useLocation
} from 'react-router-dom';
import { useAuth } from './context/AuthContext';

import { NotificationsPage } from './pages/NotificationsPage';
import { LandingLoginPage } from './pages/LandingLoginPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { HomeFeedPage } from './pages/HomeFeedPage';
import { PostComposerPage } from './pages/PostComposerPage';
import { AdminAppealsPage } from './pages/admin/AdminAppealsPage';
import { AdminCoursesPage } from './pages/admin/AdminCoursesPage';
import { PostDetailPage } from './pages/PostDetailPage';
import { SearchExplorePage } from './pages/SearchExplorePage';
import { CoursePage } from './pages/CoursePage';
import GeneralSettingsPage from './pages/GeneralSettingsPage';
import SecuritySettingsPage from './pages/SecuritySettingsPage';
import StudentViolationHistoryPage from './pages/StudentViolationHistoryPage';
import { CoursesPage } from './pages/CoursesPage';
import { StudentProfilePage } from './pages/StudentProfilePage';
import { SavedResourcesPage } from './pages/SavedResourcesPage';
import { MessagesPage } from './pages/MessagesPage';
import { AskQuestionPage } from './pages/AskQuestionPage';
import { DiscussionsPage } from './pages/DiscussionsPage';
import { MobileViewPage } from './pages/MobileViewPage';
import { RewardsPage } from './pages/RewardsPage';
import { RewardCouponPage } from './pages/RewardCouponPage';

import { AdminLayout } from './components/layout/AdminLayout';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { AdminUsersPage } from './pages/admin/AdminUsersPage';
import { AdminModerationPage } from './pages/admin/AdminModerationPage';
import { AdminAuditPage } from './pages/admin/AdminAuditPage';

// Protect every platform page.
const ProtectedRoute: React.FC = () => {
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950 text-white">
        <div className="text-center">
          <div className="w-9 h-9 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-sm text-slate-300">Verifying your session...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return <Outlet />;
};

// Admin-only authorization (authentication is already checked above).
const AdminRouteGuard: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAdmin } = useAuth();

  if (!isAdmin) {
    return <Navigate to="/feed" replace />;
  }

  return <>{children}</>;
};

export const App: React.FC = () => {
  const navigate = useNavigate();

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)) {
        return;
      }

      switch (e.key) {
        case '1': navigate('/login'); break;
        case '2': navigate('/feed'); break;
        case '3': navigate('/compose'); break;
      
        case '5': navigate('/explore'); break;
        case '6': navigate('/courses/SE-322'); break;
        case '7': navigate('/profile/me'); break;
        case '8': navigate('/saved'); break;
        case '9': navigate('/ask'); break;
        case '0': navigate('/discussions'); break;
     
       
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [navigate]);

  return (
    <Routes>
      {/* Public authentication pages */}
<Route path="/login" element={<LandingLoginPage />} />
<Route path="/forgot" element={<ForgotPasswordPage />} />

      {/* All platform pages require a valid session */}
      <Route element={<ProtectedRoute />}>
        <Route path="/" element={<Navigate to="/feed" replace />} />
        <Route path="/feed" element={<HomeFeedPage />} />
        <Route path="/compose" element={<PostComposerPage />} />
        <Route path="/post/:id" element={<PostDetailPage />} />
        <Route path="/messages" element={<MessagesPage />} />
        <Route path="/explore" element={<SearchExplorePage />} />
        <Route path="/settings/general" element={<GeneralSettingsPage />} />
        <Route path="/settings/security" element={<SecuritySettingsPage />} />
        <Route path="/settings/violations" element={<StudentViolationHistoryPage />} />
        <Route path="/courses" element={<CoursesPage />} />
        <Route path="/courses/:code" element={<CoursePage />} />
        <Route path="/profile/:id" element={<StudentProfilePage />} />
        <Route path="/saved" element={<SavedResourcesPage />} />
        <Route path="/ask" element={<AskQuestionPage />} />
        <Route path="/discussions" element={<DiscussionsPage />} />
        <Route path="/mobile" element={<MobileViewPage />} />
        <Route path="/notifications" element={<NotificationsPage />} />
        <Route path="/getrewards" element={<RewardsPage />} />
        <Route path="/getrewards/coupon/:id" element={<RewardCouponPage />} />

        {/* Admin portal: authenticated ADMIN or SUPER_ADMIN only */}
        <Route
          path="/admin"
          element={
            <AdminRouteGuard>
              <AdminLayout />
            </AdminRouteGuard>
          }
        >
          <Route index element={<AdminDashboardPage />} />
          <Route path="users" element={<AdminUsersPage />} />
          <Route path="courses" element={<AdminCoursesPage />} />
          <Route path="moderation" element={<AdminModerationPage />} />
          <Route path="appeals" element={<AdminAppealsPage />} />
          <Route path="audit" element={<AdminAuditPage />} />
        </Route>
      </Route>

      {/* Unknown routes */}
      <Route path="*" element={<Navigate to="/feed" replace />} />
    </Routes>
  );
};

