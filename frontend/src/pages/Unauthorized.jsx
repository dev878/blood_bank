import { Link } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getHomeRoute } from '../utils/roles';
import Button from '../components/ui/Button';

export default function Unauthorized() {
  const { isAuthenticated, user } = useAuth();
  const home = isAuthenticated ? getHomeRoute(user?.role) : '/login';

  return (
    <div className="w-full max-w-md bg-white border border-[#E2E8F0] rounded-xl shadow-[var(--shadow-card)] p-6 text-center">
      <div className="h-12 w-12 rounded-full bg-rose-50 border border-rose-200 flex items-center justify-center text-[#E11D48] mx-auto mb-4">
        <ShieldAlert className="h-6 w-6" />
      </div>
      <h1 className="text-lg font-semibold text-[#0F172A]">Access Restricted</h1>
      <p className="text-xs text-[#64748B] mt-1.5 leading-relaxed">
        Your current account role does not have permission to view this clinical workspace.
      </p>
      <div className="mt-5 flex justify-center">
        <Link to={home}>
          <Button variant="primary" size="md">
            Return to Workspace
          </Button>
        </Link>
      </div>
    </div>
  );
}
