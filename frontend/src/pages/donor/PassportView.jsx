import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Award,
  ArrowRight,
  Droplet,
  HeartPulse,
  Pill,
  Stethoscope,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import * as donorAPI from '../../api/donor';
import Button from '../../components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card';
import EmptyState from '../../components/ui/EmptyState';
import StatusBadge from '../../components/ui/StatusBadge';
import { AlertBanner } from '../../components/ui/FormControls';

export default function PassportView() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [profileMissing, setProfileMissing] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const profileRes = await donorAPI.getMyProfile();
        if (!active) return;
        const passportRes = await donorAPI.getHealthPassport(profileRes.donor.id);
        if (!active) return;
        setData(passportRes);
      } catch (err) {
        if (!active) return;
        if (err.response?.status === 404) {
          setProfileMissing(true);
        } else {
          setError(err.response?.data?.error || 'Failed to load Health Passport.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    if (user?.id) load();
    return () => {
      active = false;
    };
  }, [user?.id]);

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-28 rounded-xl bg-white border border-[#E2E8F0] animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="h-80 rounded-xl bg-white border border-[#E2E8F0] animate-pulse" />
          <div className="h-80 rounded-xl bg-white border border-[#E2E8F0] animate-pulse" />
        </div>
      </div>
    );
  }

  if (profileMissing) {
    return (
      <Card className="max-w-lg mx-auto p-6 text-center">
        <div className="h-11 w-11 rounded-full bg-[#FEF2F2] border border-red-200 flex items-center justify-center text-[#DC2626] mx-auto mb-3">
          <HeartPulse className="h-5 w-5" />
        </div>
        <h1 className="text-lg font-semibold text-[#0F172A]">
          Health Passport Unavailable
        </h1>
        <p className="text-xs text-[#64748B] mt-1.5 leading-relaxed">
          Complete your donor profile first to unlock your verified Health Passport.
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

  if (!data?.donor) return null;

  const { donor } = data;
  const donations = data.donations || [];
  const visits = data.visits || data.doctor_visits || [];
  const milestones = data.milestones || {};
  const earnedMilestones = Array.isArray(milestones.earned) ? milestones.earned : [];
  const nextMilestone = milestones.next || null;
  const rawProgress = milestones.progress;
  const progressPct =
    typeof rawProgress === 'number'
      ? Math.min(100, Math.max(0, rawProgress))
      : typeof rawProgress?.percentage === 'number'
        ? Math.min(100, Math.max(0, rawProgress.percentage))
        : 0;

  const latestHbDonation = donations.find((d) => d.hemoglobin_reading != null);
  const allPrescriptions = visits.flatMap((v) =>
    (v.prescriptions || []).map((rx) => ({
      ...rx,
      visitDate: v.visit_date,
      doctorName: v.doctor_name,
    }))
  );

  return (
    <div className="space-y-6">
      {/* Header Passport Card */}
      <Card className="p-5 sm:p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#DC2626]">
                Clinical Health Record
              </span>
              <StatusBadge status={donor.status} />
            </div>
            <h1 className="text-2xl font-bold text-[#0F172A] tracking-tight mt-1">
              Donor Health Passport
            </h1>
            <p className="text-xs text-[#64748B] mt-0.5">
              {donor.full_name}
              {donor.abha_id ? ` · ABHA ${donor.abha_id}` : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="px-3.5 py-2 rounded-lg bg-[#FEF2F2] border border-red-200">
              <div className="text-[10px] font-medium uppercase tracking-wider text-[#64748B]">
                Blood Type
              </div>
              <div className="text-lg font-bold text-[#DC2626] tabular-nums">
                {donor.blood_type || '—'}
              </div>
            </div>
            <div className="px-3.5 py-2 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
              <div className="text-[10px] font-medium uppercase tracking-wider text-[#64748B]">
                Total Donations
              </div>
              <div className="text-lg font-bold text-[#0F172A] tabular-nums">
                {donor.total_donations ?? donations.length}
              </div>
            </div>
            <div className="px-3.5 py-2 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
              <div className="text-[10px] font-medium uppercase tracking-wider text-[#64748B]">
                Last Hemoglobin
              </div>
              <div className="text-lg font-bold text-[#059669] tabular-nums">
                {latestHbDonation
                  ? `${latestHbDonation.hemoglobin_reading} g/dL`
                  : 'N/A'}
              </div>
            </div>
          </div>
        </div>
      </Card>

      {/* Milestones Card */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Award className="h-4 w-4 text-[#DC2626]" />
            <CardTitle>Donation Milestones</CardTitle>
          </div>
          {nextMilestone && (
            <span className="text-xs text-[#64748B] tabular-nums">
              Next:{' '}
              <strong className="text-[#0F172A]">
                {nextMilestone.label || nextMilestone.title || nextMilestone.name}
              </strong>
              {nextMilestone.remaining != null ? ` (${nextMilestone.remaining} remaining)` : ''}
            </span>
          )}
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="text-[#64748B]">Milestone Progress</span>
              <span className="font-semibold text-[#0F172A] tabular-nums">
                {Math.round(progressPct)}%
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-[#F1F5F9] overflow-hidden border border-[#E2E8F0]">
              <div
                className="h-full bg-[#DC2626] rounded-full transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          {earnedMilestones.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {earnedMilestones.map((m, idx) => {
                const label =
                  typeof m === 'string'
                    ? m
                    : m.label || m.title || m.name || m.key;
                return (
                  <span
                    key={m.key || m.id || m.threshold || idx}
                    title={m.description || label}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-emerald-50 text-[#059669] border border-emerald-200"
                  >
                    <Award className="h-3.5 w-3.5" />
                    {label}
                  </span>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-[#64748B]">
              Complete your first verified donation to earn milestone badges.
            </p>
          )}
        </CardContent>
      </Card>

      {/* Main 2-column Timeline + Clinical Records */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left: Donations & Hemoglobin */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Droplet className="h-4 w-4 text-[#DC2626]" />
              <CardTitle>Donation &amp; Hemoglobin History</CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            {donations.length === 0 ? (
              <EmptyState
                icon={Droplet}
                title="No donations yet"
                description="Your verified collections and hemoglobin readings will appear here."
              />
            ) : (
              <div className="space-y-4 border-l-2 border-[#E2E8F0] pl-4 ml-2">
                {donations.map((d, idx) => (
                  <div key={d.id || idx} className="relative">
                    <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-[#DC2626] ring-4 ring-white" />
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#0F172A]">
                        {(d.donation_type || 'voluntary').toUpperCase()} · {d.units} unit(s)
                      </span>
                      <span className="text-[11px] text-[#64748B] tabular-nums">
                        {new Date(d.donation_date).toLocaleDateString()}
                      </span>
                    </div>
                    <p className="text-xs text-[#475569] mt-0.5 tabular-nums">
                      Hemoglobin:{' '}
                      <strong className="text-[#0F172A]">
                        {d.hemoglobin_reading != null ? `${d.hemoglobin_reading} g/dL` : 'Not recorded'}
                      </strong>
                    </p>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Right: Doctor Visits & Prescriptions */}
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Stethoscope className="h-4 w-4 text-[#0284C7]" />
                <CardTitle>Doctor Visits</CardTitle>
              </div>
            </CardHeader>
            <CardContent>
              {visits.length === 0 ? (
                <EmptyState
                  icon={Stethoscope}
                  title="No doctor visits logged"
                  description="Clinical consultations recorded by connected hospitals will appear here."
                />
              ) : (
                <div className="space-y-4 border-l-2 border-[#E2E8F0] pl-4 ml-2">
                  {visits.map((v, idx) => (
                    <div key={v.id || idx} className="relative">
                      <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-[#0284C7] ring-4 ring-white" />
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#0F172A]">
                          {v.hospital_name ? `${v.hospital_name} · ` : ''}
                          Dr. {v.doctor_name}
                        </span>
                        <span className="text-[11px] text-[#64748B] tabular-nums">
                          {new Date(v.visit_date || v.created_at).toLocaleDateString()}
                        </span>
                      </div>
                      <p className="text-xs text-[#475569] mt-1 leading-relaxed">
                        {v.diagnosis_notes || 'No clinical notes recorded.'}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Pill className="h-4 w-4 text-[#059669]" />
                <CardTitle>Prescriptions</CardTitle>
              </div>
            </CardHeader>
            <CardContent>
              {allPrescriptions.length === 0 ? (
                <EmptyState
                  icon={Pill}
                  title="No prescriptions"
                  description="Medications prescribed during hospital visits will appear here."
                />
              ) : (
                <div className="space-y-2.5">
                  {allPrescriptions.map((rx, idx) => (
                    <div
                      key={rx.id || idx}
                      className="p-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#0F172A]">
                          {rx.medicine_name}
                        </span>
                        {rx.visitDate && (
                          <span className="text-[11px] text-[#64748B] tabular-nums">
                            {new Date(rx.visitDate).toLocaleDateString()}
                          </span>
                        )}
                      </div>
                      {(rx.dosage || rx.duration) && (
                        <p className="text-xs text-[#475569] mt-0.5">
                          {[rx.dosage, rx.duration].filter(Boolean).join(' · ')}
                        </p>
                      )}
                      {rx.instructions && (
                        <p className="text-[11px] text-[#64748B] mt-1">
                          {rx.instructions}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
