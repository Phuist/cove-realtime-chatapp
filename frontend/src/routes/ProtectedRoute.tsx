import { Navigate, Outlet } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { ChatPageSkeleton } from '../features/chat/components/ChatSkeletons';

export const ProtectedRoute = () => {
  const { isAuthenticated, isInitializing } = useAuthStore();

  if (isInitializing) {
    return <ChatPageSkeleton />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return <Outlet />;
};
