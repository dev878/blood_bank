import { Link } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getHomeRoute } from '../utils/roles';
import Button from '../components/ui/Button';

export default function Unauthorized() {
  const { isAuthenticated, user } = useAuth();
  const home = isAuthenticated ? getHomeRoute(user?.role) : '/login';

  return (
    <div className="min-h-dvh bg-white flex items-center justify-center p-6">
      <div className="w-full max-w-md border border-[#E5E5E5] rounded-xl p-8 text-center">
        <div className="h-11 w-11 rounded-full bg-[#F3F4F6] border border-[#E5E5E5] flex items-center justify-center text-[#DC2626] mx-auto mb-4">
          <ShieldAlert className="h-5 w-5" />
        </div>
        <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#6B6E75]">
          403 / Restricted
        </p>
        <h1 className="font-display text-lg font-semibold text-[#1C1D20] mt-1">
          Access Restricted
        </h1>
        <p className="text-xs text-[#6B6E75] mt-2 leading-relaxed">
          Your current account role does not have permission to view this clinical workspace.
        </p>
        <div className="mt-6 flex justify-center">
          <Link to={home}>
            <Button variant="primary" size="md">
              Return to Workspace
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
