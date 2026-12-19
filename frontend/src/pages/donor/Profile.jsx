import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  Droplet,
  HeartPulse,
  MapPin,
  Phone,
  ShieldCheck,
  User,
} from 'lucide-react';
import * as donorAPI from '../../api/donor';
import { useAuth } from '../../context/AuthContext';
import Button from '../../components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card';
import StatCard from '../../components/ui/StatCard';
import StatusBadge from '../../components/ui/StatusBadge';
import { AlertBanner } from '../../components/ui/FormControls';

export default function Profile() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [donor, setDonor] = useState(null);
  const [eligibility, setEligibility] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [profileMissing, setProfileMissing] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const data = await donorAPI.getMyProfile();
        if (!active) return;
        setDonor(data.donor);
        try {
          const eligRes = await donorAPI.checkEligibility(data.donor.id);
          if (active) setEligibility(eligRes);
        } catch {
          // Optional eligibility check
        }
      } catch (err) {
        if (!active) return;
        if (err.response?.status === 404) {
          setProfileMissing(true);
        } else {
          setError(err.response?.data?.error || 'Failed to load donor profile.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-24 rounded-xl bg-white border border-[#E2E8F0] animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="h-64 rounded-xl bg-white border border-[#E2E8F0] animate-pulse" />
          <div className="h-64 rounded-xl bg-white border border-[#E2E8F0] animate-pulse" />
        </div>
      </div>
    );
  }

  if (profileMissing) {
    return (
      <Card className="max-w-lg mx-auto p-6 text-center">
        <div className="h-11 w-11 rounded-full bg-[#FEF2F2] border border-red-200 flex items-center justify-center text-[#DC2626] mx-auto mb-3">
          <Droplet className="h-5 w-5" />
        </div>
        <h1 className="text-lg font-semibold text-[#0F172A]">
          Complete Your Donor Profile
        </h1>
        <p className="text-xs text-[#64748B] mt-1.5 leading-relaxed">
          Your account is active, but your clinical donor profile has not been configured yet.
        </p>
        <div className="mt-5">
          <Button
            variant="primary"
            onClick={() => navigate('/donor/complete-profile')}
          >
            Complete Profile
            <ArrowRight className="h-4 w-4" />
          </Button>
        </div>
      </Card>
    );
  }

  if (error) {
    return <AlertBanner tone="error">{error}</AlertBanner>;
  }

  if (!donor) return null;

  const isMale = donor.gender?.toLowerCase() === 'male';
  const minHemoglobin = isMale ? '13.0' : '12.5';
  const initials = (donor.full_name || user?.full_name || 'D')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="space-y-6">
      {/* Clinical Profile Banner */}
      <Card className="p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <div className="h-14 w-14 rounded-xl bg-[#FEF2F2] border border-red-200 text-[#DC2626] font-bold text-lg flex items-center justify-center shrink-0">
              {initials}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-xl font-bold text-[#0F172A] tracking-tight truncate">
                  {donor.full_name}
                </h1>
                <StatusBadge status={donor.status} />
              </div>
              <p className="text-xs text-[#64748B] mt-0.5 truncate">{donor.email}</p>
              {(donor.abha_id || user?.abha_id) && (
                <p className="text-xs text-[#475569] mt-1 font-mono">
                  ABHA ID: {donor.abha_id || user?.abha_id}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3 self-start sm:self-center">
            <div className="px-4 py-2 rounded-xl bg-[#FEF2F2] border border-red-200 text-center">
              <div className="text-[11px] font-medium uppercase tracking-wider text-[#64748B]">
                Blood Group
              </div>
              <div className="text-xl font-bold text-[#DC2626] tabular-nums">
                {donor.blood_type}
              </div>
            </div>
          </div>
        </div>
      </Card>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          label="Total Donations"
          value={donor.total_donations || 0}
          sublabel="Lifetime verified collections"
          icon={Droplet}
          tone="crimson"
        />
        <StatCard
          label="Min. Hemoglobin"
          value={`${minHemoglobin} g/dL`}
          sublabel={`${donor.gender || 'Standard'} clinical threshold`}
          icon={HeartPulse}
          tone="info"
        />
        <StatCard
          label="Eligibility Status"
          value={
            eligibility
              ? eligibility.eligible
                ? 'Eligible'
                : `${eligibility.daysRemaining ?? '—'}d wait`
              : donor.status === 'eligible'
                ? 'Eligible'
                : 'Review'
          }
          sublabel={
            eligibility?.nextEligibleDate
              ? `Next: ${new Date(eligibility.nextEligibleDate).toLocaleDateString()}`
              : 'Based on 56-day recovery window'
          }
          icon={ShieldCheck}
          tone={eligibility?.eligible || donor.status === 'eligible' ? 'emerald' : 'amber'}
        />
      </div>

      {donor.status === 'deferred' && (
        <AlertBanner tone="error" title="Donation Eligibility Deferred">
          Your donation eligibility has been temporarily or permanently deferred by blood bank clinical staff.
          {donor.deferral_reason && (
            <span className="block mt-1 font-medium">
              Reason: {donor.deferral_reason}
            </span>
          )}
        </AlertBanner>
      )}

      {/* Details Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Personal &amp; Clinical Details</CardTitle>
          </CardHeader>
          <CardContent className="divide-y divide-[#E2E8F0]">
            <div className="py-3 first:pt-0 flex items-center justify-between gap-4">
              <span className="inline-flex items-center gap-2 text-xs text-[#64748B]">
                <User className="h-3.5 w-3.5" /> Gender
              </span>
              <span className="text-sm font-medium text-[#0F172A]">
                {donor.gender || 'Not specified'}
              </span>
            </div>
            <div className="py-3 flex items-center justify-between gap-4">
              <span className="inline-flex items-center gap-2 text-xs text-[#64748B]">
                <Calendar className="h-3.5 w-3.5" /> Date of Birth
              </span>
              <span className="text-sm font-medium text-[#0F172A] tabular-nums">
                {donor.date_of_birth
                  ? new Date(donor.date_of_birth).toLocaleDateString()
                  : 'Not specified'}
              </span>
            </div>
            <div className="py-3 flex items-center justify-between gap-4">
              <span className="inline-flex items-center gap-2 text-xs text-[#64748B]">
                <Phone className="h-3.5 w-3.5" /> Phone
              </span>
              <span className="text-sm font-medium text-[#0F172A] tabular-nums">
                {donor.phone || 'Not provided'}
              </span>
            </div>
            <div className="py-3 last:pb-0 flex items-start justify-between gap-4">
              <span className="inline-flex items-center gap-2 text-xs text-[#64748B] shrink-0">
                <MapPin className="h-3.5 w-3.5" /> Address
              </span>
              <span className="text-sm text-[#0F172A] text-right">
                {donor.address || 'Not provided'}
              </span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Donation Readiness</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="p-4 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#64748B]">
                  Staff Verification
                </span>
                <StatusBadge status={donor.status} />
              </div>
              {eligibility && (
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[#64748B]">
                    Interval Check
                  </span>
                  <StatusBadge
                    status={eligibility.eligible ? 'eligible' : 'pending_review'}
                    label={
                      eligibility.eligible
                        ? 'Eligible to Donate'
                        : `${eligibility.daysRemaining} days remaining`
                    }
                  />
                </div>
              )}
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#64748B]">
                  Last Donation Date
                </span>
                <span className="text-xs font-semibold text-[#0F172A] tabular-nums">
                  {donor.last_donation_date
                    ? new Date(donor.last_donation_date).toLocaleDateString()
                    : 'No donations recorded yet'}
                </span>
              </div>
            </div>

            {donor.status === 'pending_review' && (
              <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
                <AlertTriangle className="h-4 w-4 text-[#D97706] shrink-0 mt-0.5" />
                <span>
                  Your profile is awaiting initial verification by blood bank staff before your first scheduled collection.
                </span>
              </div>
            )}

            <div className="flex flex-wrap gap-2 pt-1">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => navigate('/donor/history')}
              >
                View Donation History
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => navigate('/donor/passport')}
              >
                Open Health Passport
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
