import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuthStore } from '@/store/authStore';
import { motion } from 'framer-motion';

const ProtectedRoute = () => {
  const { isAuthenticated, isLoading, profile, isAdmin } = useAuthStore();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-[#F4F6F0] dark:bg-[#060D06]">
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
          className="w-12 h-12 border-4 border-[#233818] dark:border-[#d3da0c] border-t-transparent rounded-full"
        />
      </div>
    );
  }

  if (!isAuthenticated) {
    // Unauthenticated visitors attempting to reach /admin/* go to the dedicated Admin Login portal
    const targetLogin = location.pathname.startsWith('/admin') ? '/admin/login' : '/login';
    const fullFrom = `${location.pathname}${location.search || ''}${location.hash || ''}`;
    return <Navigate to={targetLogin} state={{ from: fullFrom }} replace />;
  }

  // Wait for profile to load before making role checks
  if (!profile) {
    // Removed console.log for production
    return (
      <div className="min-h-dvh flex items-center justify-center bg-[#F4F6F0] dark:bg-[#060D06]">
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
          className="w-12 h-12 border-4 border-[#233818] dark:border-[#d3da0c] border-t-transparent rounded-full"
        />
      </div>
    );
  }

  const role = profile?.role_type || profile?.role;
  const isAdminUser = isAdmin ? isAdmin() : false;
  const path = location.pathname;

  // Removed console.log for production

  // Admin routes - only admins can access
  const isAdminPath = path.startsWith('/admin');
  if (isAdminPath && !isAdminUser) {
    // Removed console.log for production
    return <Navigate to="/" replace />;
  }

  // Strict Admin Isolation: authenticated admins stay exclusively inside /admin/*
  if (isAdminUser && !isAdminPath) {
    return <Navigate to="/admin" replace />;
  }

  // Business routes (includes legacy ORGANIZER role - treated as BUSINESS)
  const isBusinessPath = path.startsWith('/dashboard/business');
  if (isBusinessPath && role !== 'business' && role !== 'organizer' && !isAdminUser) {
    return <Navigate to="/" replace />;
  }

  // If business user tries to access user pages, redirect to business dashboard
  if ((role === 'business' || role === 'organizer') && (path === '/dashboard' || path === '/dashboard/user')) {
    return <Navigate to="/dashboard/business" replace />;
  }

  // Artist routes (includes legacy DJ role - treated as ARTIST)
  const isArtistPath = path.startsWith('/dashboard/artist');
  if (isArtistPath && role !== 'artist' && role !== 'dj' && !isAdminUser) {
    return <Navigate to="/" replace />;
  }

  // If artist tries to access user pages, redirect to artist dashboard
  if ((role === 'artist' || role === 'dj') && (path === '/dashboard' || path === '/dashboard/user')) {
    return <Navigate to="/dashboard/artist" replace />;
  }

  // Vendor routes are disabled (entertainment-only platform)
  const isVendorPath = path.startsWith('/dashboard/vendor');
  if (isVendorPath && !isAdminUser) {
    return <Navigate to="/" replace />;
  }

  // Removed console.log for production
  return <Outlet />;
};

export default ProtectedRoute;
