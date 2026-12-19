import { useState, useEffect, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Clock,
  Droplet,
  Printer,
  ShieldAlert,
} from 'lucide-react';
import * as donorAPI from '../../api/donor';
import * as donationAPI from '../../api/donation';
import { useAuth } from '../../context/AuthContext';
import {
  formatClinicalDate,
  formatCountdown,
} from '../../utils/date';
import DonorQrMatrix from '../../components/donor/DonorQrMatrix';
import Button from '../../components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card';
import { LedgerStrip } from '../../components/ui/StatCard';
import StatusBadge, { BloodGroupTag } from '../../components/ui/StatusBadge';
import EmptyState from '../../components/ui/EmptyState';
import { AlertBanner } from '../../components/ui/FormControls';
import { useToast } from '../../components/ui/ToastProvider';

const TABS = [
  { key: 'profile', label: 'Profile', route: '/donor/profile' },
  { key: 'screening', label: 'Screening', route: '/donor/hub?tab=screening' },
  { key: 'history', label: 'History', route: '/donor/history' },
  { key: 'passport', label: 'QR Card', route: '/donor/passport' },
];

const SCREENING_QUESTIONS = [
  {
    key: 'weightOk',
    index: '01',
    prompt: 'Are you between 18 and 65 years of age and weighing at least 50 kg?',
    detail: 'Standard minimum body-mass and age criterion for safe whole-blood collection.',
    safeAnswer: true,
  },
  {
    key: 'feelWellToday',
    index: '02',
    prompt: 'Are you feeling completely well and rested today?',
    detail: 'Donors should be afebrile, hydrated, and free of acute malaise.',
    safeAnswer: true,
  },
  {
    key: 'recentFeverOrInfection',
    index: '03',
    prompt: 'Have you had a fever, sore throat, cough, or active infection in the last 14 days?',
    detail: 'Select No if you have been free of fever and infection.',
    safeAnswer: false,
  },
  {
    key: 'recentSurgeryOrTattoo',
    index: '04',
    prompt: 'Have you had any surgery, tattoo, piercing, or dental extraction in the last 6 months?',
    detail: 'Select No if you have had no recent invasive procedures or tattoos.',
    safeAnswer: false,
  },
  {
    key: 'onAntibioticsOrMeds',
    index: '05',
    prompt: 'Are you currently taking antibiotics or any disqualifying medications?',
    detail: 'Select No if you are off antibiotics and high-risk medications.',
    safeAnswer: false,
  },
];

export default function DonorHub({ defaultTab = 'profile' }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const toast = useToast();

  const queryTab = searchParams.get('tab');
  const activeTab =
    queryTab && TABS.some((t) => t.key === queryTab) ? queryTab : defaultTab;

  const [donor, setDonor] = useState(null);
  const [eligibility, setEligibility] = useState(null);
  const [donations, setDonations] = useState([]);
  const [passport, setPassport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [profileMissing, setProfileMissing] = useState(false);
  const [error, setError] = useState('');

  // Screening quiz state
  const [answers, setAnswers] = useState({
    weightOk: null,
    feelWellToday: null,
    recentFeverOrInfection: null,
    recentSurgeryOrTattoo: null,
    onAntibioticsOrMeds: null,
  });
  const [screeningLoading, setScreeningLoading] = useState(false);
  const [screeningResult, setScreeningResult] = useState(null);
  const [screeningError, setScreeningError] = useState('');

  // Live ticker for deferral_until countdown
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  const loadDonorData = useCallback(async () => {
    setError('');
    try {
      const profileRes = await donorAPI.getMyProfile();
      const donorProfile = profileRes.donor;
      setDonor(donorProfile);
      setProfileMissing(false);

      const [eligRes, donRes, passRes] = await Promise.allSettled([
        donorAPI.checkEligibility(donorProfile.id),
        donationAPI.list({}),
        donorAPI.getHealthPassport(donorProfile.id),
      ]);

      if (eligRes.status === 'fulfilled') {
        setEligibility(eligRes.value);
      }
      if (donRes.status === 'fulfilled') {
        setDonations(donRes.value.donations || []);
      }
      if (passRes.status === 'fulfilled') {
        setPassport(passRes.value);
      }
    } catch (err) {
      if (err.response?.status === 404) {
        setProfileMissing(true);
      } else {
        setError(err.response?.data?.error || 'Failed to load donor workspace.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDonorData();
  }, [loadDonorData]);

  const handleSelectTab = (tab) => {
    navigate(tab.route);
  };

  const handleAnswer = (key, val) => {
    setAnswers((prev) => ({ ...prev, [key]: val }));
    setScreeningError('');
  };

  const allAnswered = SCREENING_QUESTIONS.every((q) => answers[q.key] !== null);

  const handleSubmitScreening = async (e) => {
    e.preventDefault();
    if (!allAnswered) {
      setScreeningError('Please answer all 5 screening questions before submitting.');
      return;
    }
    setScreeningLoading(true);
    setScreeningError('');
    try {
      const res = await donorAPI.submitScreening({ answers });
      setScreeningResult(res);
      const passed = Boolean(res.screening_passed ?? res.eligible ?? res.passed);
      if (passed) {
        toast.success('Pre-donation self-screening cleared.');
      } else {
        toast.info('Screening recorded. Temporary deferral applied.');
      }
      await loadDonorData();
    } catch (err) {
      setScreeningError(
        err.response?.data?.error || 'Unable to submit pre-donation screening.'
      );
    } finally {
      setScreeningLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-24 rounded-xl border border-[#E5E5E5] bg-[#F3F4F6]/60 animate-pulse" />
        <div className="h-28 border-y border-[#E5E5E5] bg-white animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="h-64 rounded-xl border border-[#E5E5E5] animate-pulse" />
          <div className="h-64 rounded-xl border border-[#E5E5E5] animate-pulse" />
        </div>
      </div>
    );
  }

  if (profileMissing) {
    return (
      <div className="max-w-lg mx-auto border border-[#E5E5E5] rounded-xl p-8 text-center">
        <div className="h-11 w-11 rounded-full bg-[#F3F4F6] border border-[#E5E5E5] flex items-center justify-center text-[#DC2626] mx-auto mb-3">
          <Droplet className="h-5 w-5" />
        </div>
        <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#6B6E75]">
          Onboarding Required
        </p>
        <h1 className="font-display text-lg font-semibold text-[#1C1D20] mt-1">
          Complete Your Donor Profile
        </h1>
        <p className="text-xs text-[#6B6E75] mt-1.5 leading-relaxed">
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
      </div>
    );
  }

  if (error) {
    return <AlertBanner tone="error">{error}</AlertBanner>;
  }

  if (!donor) return null;

  const isMale = donor.gender?.toLowerCase() === 'male';
  const minHemoglobin = isMale ? '13.0' : '12.5';
  const deferralUntil = donor.deferral_until || eligibility?.deferral_until || screeningResult?.deferral_until;
  const deferralCountdown = deferralUntil ? formatCountdown(deferralUntil, nowMs) : null;
  const isDeferred = donor.status === 'deferred';

  // Passport data (safe fallback to donor + donations if passport endpoint omits anything)
  const passportDonor = passport?.donor || donor;
  const passportDonations = passport?.donations || donations;
  const milestones = passport?.milestones || {};
  const earnedMilestones = (Array.isArray(milestones.earned) ? milestones.earned : []).filter(
    (m) => (m.threshold ?? 1) >= 1
  );
  const nextMilestone = milestones.next || null;
  const rawProgress = milestones.progress;
  const progressPct =
    typeof rawProgress === 'number'
      ? Math.min(100, Math.max(0, rawProgress))
      : typeof rawProgress?.percentage === 'number'
        ? Math.min(100, Math.max(0, rawProgress.percentage))
        : 0;
  const latestHb = passportDonations.find((d) => d.hemoglobin_reading != null);
  const hbHistory =
    passport?.hemoglobinReadings?.length > 0
      ? passport.hemoglobinReadings
      : passportDonations
          .filter((d) => d.hemoglobin_reading != null)
          .map((d) => ({
            date: d.donation_date,
            value: parseFloat(d.hemoglobin_reading),
          }));

  const ledgerItems = [
    {
      index: '01',
      eyebrow: 'LIFETIME UNITS',
      value: String(donor.total_donations ?? donations.length ?? 0),
      sublabel: 'Verified whole-blood / component collections',
      tone: 'default',
    },
    {
      index: '02',
      eyebrow: 'MIN HEMOGLOBIN',
      value: `${minHemoglobin} g/dL`,
      sublabel: `${donor.gender || 'Standard'} clinical threshold`,
      tone: 'default',
    },
    {
      index: '03',
      eyebrow: 'ELIGIBILITY',
      value: isDeferred
        ? 'Deferred'
        : eligibility
          ? eligibility.eligible
            ? 'Eligible'
            : `${eligibility.daysRemaining ?? '—'}d wait`
          : donor.status === 'eligible'
            ? 'Eligible'
            : 'Pending',
      sublabel:
        isDeferred && deferralCountdown && !deferralCountdown.expired
          ? `Resumes in ${deferralCountdown.label.replace(' left', '')}`
          : eligibility?.nextEligibleDate
            ? `Next: ${formatClinicalDate(eligibility.nextEligibleDate)}`
            : '56-day recovery window',
      tone: isDeferred
        ? 'crimson'
        : eligibility?.eligible || donor.status === 'eligible'
          ? 'emerald'
          : 'amber',
    },
    {
      index: '04',
      eyebrow: 'LAST COLLECTION',
      value: donor.last_donation_date
        ? formatClinicalDate(donor.last_donation_date)
        : 'None yet',
      sublabel: latestHb
        ? `Last Hb: ${latestHb.hemoglobin_reading} g/dL`
        : 'Awaiting initial reading',
      tone: 'default',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Editorial Donor Header */}
      <div className="no-print flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#6B6E75]">
            Donor Clinical Hub
          </p>
          <div className="flex flex-wrap items-center gap-3 mt-1">
            <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#1C1D20]">
              {donor.full_name}
            </h1>
            <BloodGroupTag group={donor.blood_type} />
            <StatusBadge status={donor.status} />
          </div>
          <p className="font-mono text-xs text-[#6B6E75] mt-1">
            {donor.email}
            {(donor.abha_id || user?.abha_id) &&
              ` · ABHA ${donor.abha_id || user?.abha_id}`}
          </p>
        </div>

        {/* Sub-navigation Tabs */}
        <div
          role="tablist"
          aria-label="Donor Hub Sections"
          className="flex flex-wrap items-center gap-1.5"
        >
          {TABS.map((tab) => {
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleSelectTab(tab)}
                className={[
                  'h-8 px-3.5 rounded-full border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap',
                  active
                    ? 'bg-[#1C1D20] text-white border-[#1C1D20]'
                    : 'bg-white text-[#475569] border-[#E5E5E5] hover:border-[#1C1D20] hover:text-[#1C1D20]',
                ].join(' ')}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 4-column Hairline Ledger Strip */}
      <div className="no-print">
        <LedgerStrip items={ledgerItems} cols={4} />
      </div>

      {/* Active Deferral Countdown Banner */}
      {isDeferred && (
        <div className="no-print">
          <AlertBanner tone="error" title="Donation Eligibility Deferred">
            <div className="space-y-1">
              <p>
                Your donation eligibility is currently deferred
                {deferralUntil
                  ? ` until ${formatClinicalDate(deferralUntil)}`
                  : ' pending clinical review'}
                .
              </p>
              {donor.deferral_reason && (
                <p className="font-medium text-[#1C1D20]">
                  Reason: {donor.deferral_reason}
                </p>
              )}
              {deferralCountdown && (
                <p className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#DC2626] mt-1">
                  <Clock className="h-3.5 w-3.5" />
                  {deferralCountdown.expired
                    ? 'Deferral period elapsed — awaiting re-evaluation'
                    : `Deferral countdown: ${deferralCountdown.label}`}
                </p>
              )}
            </div>
          </AlertBanner>
        </div>
      )}

      {/* TAB 1: PROFILE */}
      {activeTab === 'profile' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Personal &amp; Clinical Details</CardTitle>
              <span className="font-mono text-[11px] text-[#6B6E75]">
                ID #{donor.id}
              </span>
            </CardHeader>
            <CardContent className="divide-y divide-[#E5E5E5]">
              <div className="py-3 first:pt-0 flex items-center justify-between gap-4">
                <span className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#6B6E75]">
                  Gender
                </span>
                <span className="text-sm font-medium text-[#1C1D20]">
                  {donor.gender || 'Not specified'}
                </span>
              </div>
              <div className="py-3 flex items-center justify-between gap-4">
                <span className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#6B6E75]">
                  Date of Birth
                </span>
                <span className="text-sm font-medium text-[#1C1D20] tabular-nums">
                  {formatClinicalDate(donor.date_of_birth)}
                </span>
              </div>
              <div className="py-3 flex items-center justify-between gap-4">
                <span className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#6B6E75]">
                  Phone
                </span>
                <span className="text-sm font-medium text-[#1C1D20] tabular-nums">
                  {donor.phone || 'Not provided'}
                </span>
              </div>
              <div className="py-3 last:pb-0 flex items-start justify-between gap-4">
                <span className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#6B6E75] shrink-0">
                  Address
                </span>
                <span className="text-sm text-[#1C1D20] text-right">
                  {donor.address || 'Not provided'}
                </span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Donation Readiness</CardTitle>
              <StatusBadge status={donor.status} />
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="border border-[#E5E5E5] rounded-lg divide-y divide-[#E5E5E5]">
                <div className="px-4 py-3 flex items-center justify-between">
                  <span className="text-xs text-[#6B6E75]">Staff Verification</span>
                  <StatusBadge status={donor.status} />
                </div>
                {eligibility && (
                  <div className="px-4 py-3 flex items-center justify-between">
                    <span className="text-xs text-[#6B6E75]">Interval Check</span>
                    <StatusBadge
                      status={eligibility.eligible ? 'eligible' : 'pending_review'}
                      label={
                        eligibility.eligible
                          ? 'Eligible to Donate'
                          : `${eligibility.daysRemaining ?? '—'} days remaining`
                      }
                    />
                  </div>
                )}
                <div className="px-4 py-3 flex items-center justify-between">
                  <span className="text-xs text-[#6B6E75]">Last Donation Date</span>
                  <span className="font-mono text-xs font-medium text-[#1C1D20] tabular-nums">
                    {donor.last_donation_date
                      ? formatClinicalDate(donor.last_donation_date)
                      : 'No donations recorded'}
                  </span>
                </div>
              </div>

              {donor.status === 'pending_review' && (
                <AlertBanner tone="warning">
                  Your profile is awaiting initial verification by blood bank staff before your first scheduled collection.
                </AlertBanner>
              )}

              <div className="flex flex-wrap gap-2 pt-1">
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => navigate('/donor/hub?tab=screening')}
                >
                  Run Pre-Donation Self-Screen
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => navigate('/donor/passport')}
                >
                  Open Digital QR Card
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 2: A3 PRE-DONATION SELF-SCREEN QUIZ */}
      {activeTab === 'screening' && (
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-6 items-start">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Pre-Donation Eligibility Self-Screen</CardTitle>
                <p className="text-xs text-[#6B6E75] mt-0.5">
                  Complete all 5 clinical screening items prior to visiting the blood bank
                </p>
              </div>
              <span className="font-mono text-[11px] text-[#6B6E75]">
                5 QUESTIONS
              </span>
            </CardHeader>
            <CardContent>
              {screeningError && (
                <AlertBanner tone="error" className="mb-4">
                  {screeningError}
                </AlertBanner>
              )}

              {screeningResult && (
                <AlertBanner
                  tone={
                    screeningResult.screening_passed ??
                    screeningResult.eligible ??
                    screeningResult.passed
                      ? 'success'
                      : 'error'
                  }
                  title={
                    screeningResult.screening_passed ??
                    screeningResult.eligible ??
                    screeningResult.passed
                      ? 'Self-Screen Passed'
                      : 'Temporary Deferral Applied'
                  }
                  className="mb-5"
                >
                  <p>
                    {screeningResult.message ||
                      (screeningResult.screening_passed ??
                      screeningResult.eligible ??
                      screeningResult.passed
                        ? 'You meet baseline pre-donation screening criteria. Final hemoglobin verification occurs on-site.'
                        : screeningResult.donor?.deferral_reason ||
                          'One or more responses require a temporary 14-day deferral before donating.')}
                  </p>
                  {(screeningResult.deferral_until ||
                    screeningResult.donor?.deferral_until) && (
                    <p className="font-mono text-[11px] text-[#DC2626] mt-1">
                      Deferral until:{' '}
                      {formatClinicalDate(
                        screeningResult.deferral_until ||
                          screeningResult.donor?.deferral_until
                      )}{' '}
                      (
                      {
                        formatCountdown(
                          screeningResult.deferral_until ||
                            screeningResult.donor?.deferral_until,
                          nowMs
                        ).label
                      }
                      )
                    </p>
                  )}
                </AlertBanner>
              )}

              <form onSubmit={handleSubmitScreening} className="divide-y divide-[#E5E5E5]">
                {SCREENING_QUESTIONS.map((q) => {
                  const val = answers[q.key];
                  return (
                    <div
                      key={q.key}
                      className="py-4 first:pt-0 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="min-w-0">
                        <div className="flex items-baseline gap-2.5">
                          <span className="font-mono text-[11px] text-[#6B6E75] shrink-0">
                            {q.index}
                          </span>
                          <p className="text-sm font-medium text-[#1C1D20]">
                            {q.prompt}
                          </p>
                        </div>
                        <p className="text-xs text-[#6B6E75] mt-1 pl-6">
                          {q.detail}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 pl-6 sm:pl-0">
                        <button
                          type="button"
                          onClick={() => handleAnswer(q.key, true)}
                          aria-pressed={val === true}
                          className={[
                            'h-8 px-3.5 rounded-full border font-mono text-xs transition-colors cursor-pointer',
                            val === true
                              ? q.safeAnswer
                                ? 'bg-[#1C1D20] text-white border-[#1C1D20]'
                                : 'bg-[#DC2626] text-white border-[#DC2626]'
                              : 'bg-white text-[#475569] border-[#E5E5E5] hover:border-[#1C1D20]',
                          ].join(' ')}
                        >
                          Yes
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAnswer(q.key, false)}
                          aria-pressed={val === false}
                          className={[
                            'h-8 px-3.5 rounded-full border font-mono text-xs transition-colors cursor-pointer',
                            val === false
                              ? !q.safeAnswer
                                ? 'bg-[#1C1D20] text-white border-[#1C1D20]'
                                : 'bg-[#DC2626] text-white border-[#DC2626]'
                              : 'bg-white text-[#475569] border-[#E5E5E5] hover:border-[#1C1D20]',
                          ].join(' ')}
                        >
                          No
                        </button>
                      </div>
                    </div>
                  );
                })}

                <div className="pt-5 flex items-center justify-between gap-3">
                  <span className="font-mono text-[11px] text-[#6B6E75] tabular-nums">
                    {
                      SCREENING_QUESTIONS.filter((q) => answers[q.key] !== null)
                        .length
                    }{' '}
                    / 5 answered
                  </span>
                  <Button
                    type="submit"
                    variant="primary"
                    loading={screeningLoading}
                    disabled={!allAnswered}
                  >
                    Submit Clinical Self-Screen
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Screening Protocol</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs text-[#475569] leading-relaxed">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="h-4 w-4 text-[#059669] shrink-0 mt-0.5" />
                <p>
                  Meeting age/weight &amp; wellness criteria with <strong className="text-[#1C1D20]">No</strong> contraindications clears pre-screening. On-site staff will still verify hemoglobin (&ge; {minHemoglobin} g/dL).
                </p>
              </div>
              <div className="flex items-start gap-2.5">
                <ShieldAlert className="h-4 w-4 text-[#DC2626] shrink-0 mt-0.5" />
                <p>
                  Any contraindication (<strong className="text-[#1C1D20]">Yes</strong> to fever, recent surgery/tattoo, or antibiotics) logs a 14-day temporary deferral with a live countdown.
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 3: HISTORY */}
      {activeTab === 'history' && (
        <Card className="overflow-hidden">
          <CardHeader>
            <div>
              <CardTitle>Donation History</CardTitle>
              <p className="text-xs text-[#6B6E75] mt-0.5">
                Chronological ledger of verified collections and hemoglobin checks
              </p>
            </div>
            <span className="font-mono text-xs text-[#6B6E75] tabular-nums">
              {donations.length} {donations.length === 1 ? 'record' : 'records'}
            </span>
          </CardHeader>
          {donations.length === 0 ? (
            <CardContent>
              <EmptyState
                icon={Droplet}
                title="No donations recorded yet"
                description="Your verified donation records and hemoglobin readings will appear here after your first collection."
              />
            </CardContent>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E5E5E5] bg-[#F3F4F6] font-mono text-[11px] uppercase tracking-[0.06em] text-[#6B6E75]">
                    <th className="py-3 px-5">Index</th>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Blood / Component</th>
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4">Units</th>
                    <th className="py-3 px-4">Hemoglobin</th>
                    <th className="py-3 px-5 text-right">Blood Bank</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E5E5] text-sm">
                  {donations.map((d, idx) => (
                    <tr key={d.id} className="hover:bg-[#F3F4F6]/50">
                      <td className="py-3.5 px-5 font-mono text-xs text-[#6B6E75] tabular-nums">
                        #{String(donations.length - idx).padStart(2, '0')}
                      </td>
                      <td className="py-3.5 px-4 font-medium text-[#1C1D20] tabular-nums">
                        {formatClinicalDate(d.donation_date, { longMonth: false })}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2">
                          <BloodGroupTag group={d.blood_type} />
                          <span className="text-xs text-[#475569]">
                            {d.component_type || 'Whole Blood'}
                          </span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusBadge
                          status="neutral"
                          label={d.donation_type || 'voluntary'}
                        />
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-[#1C1D20] tabular-nums">
                        {d.units}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs tabular-nums">
                        {d.hemoglobin_reading != null ? (
                          <span className="text-[#059669] font-medium">
                            {d.hemoglobin_reading} g/dL
                          </span>
                        ) : (
                          <span className="text-[#6B6E75]">—</span>
                        )}
                      </td>
                      <td className="py-3.5 px-5 text-right text-xs text-[#475569]">
                        {d.blood_bank_name || 'Partner Blood Bank'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* TAB 4: A4 DIGITAL DONOR QR CARD & PRINTABLE CERTIFICATE */}
      {activeTab === 'passport' && (
        <div className="space-y-6">
          <div className="no-print flex items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#1C1D20]">
                Digital Donor Card &amp; Certificate
              </h2>
              <p className="text-xs text-[#6B6E75]">
                Verified donor identity matrix, milestones, and printable clinical record
              </p>
            </div>
            <Button
              variant="dark"
              size="sm"
              onClick={() => window.print()}
            >
              <Printer className="h-3.5 w-3.5" />
              Print Donation Certificate
            </Button>
          </div>

          {/* Printable Certificate + QR Card */}
          <Card className="print-certificate overflow-hidden">
            <div className="px-6 py-5 border-b border-[#E5E5E5] bg-[#F3F4F6] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#6B6E75]">
                  BLOODBRIDGE CLINICAL NETWORK // VERIFIED DONOR CERTIFICATE
                </p>
                <h3 className="font-display text-xl font-semibold text-[#1C1D20] mt-0.5">
                  {passportDonor.full_name}
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <BloodGroupTag group={passportDonor.blood_type} />
                <StatusBadge status={passportDonor.status} />
              </div>
            </div>

            <div className="p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
              <div className="flex items-center gap-5">
                <DonorQrMatrix
                  donorId={passportDonor.id}
                  abhaId={passportDonor.abha_id}
                  bloodType={passportDonor.blood_type}
                  size={128}
                />
                <div className="space-y-2 text-xs">
                  <div>
                    <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#6B6E75] block">
                      Donor Record ID
                    </span>
                    <span className="font-mono text-sm font-medium text-[#1C1D20]">
                      BB-DNR-{String(passportDonor.id).padStart(5, '0')}
                    </span>
                  </div>
                  <div>
                    <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#6B6E75] block">
                      ABHA Health ID
                    </span>
                    <span className="font-mono text-xs text-[#1C1D20]">
                      {passportDonor.abha_id || user?.abha_id || 'Not linked'}
                    </span>
                  </div>
                  <div>
                    <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#6B6E75] block">
                      Last Collection
                    </span>
                    <span className="font-mono text-xs text-[#1C1D20]">
                      {passportDonor.last_donation_date
                        ? formatClinicalDate(passportDonor.last_donation_date)
                        : 'No collections yet'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 w-full md:w-auto border-t md:border-t-0 md:border-l border-[#E5E5E5] pt-4 md:pt-0 md:pl-6">
                <div>
                  <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#6B6E75] block">
                    Total Units
                  </span>
                  <span className="font-display text-2xl font-semibold text-[#1C1D20] tabular-nums">
                    {passportDonor.total_donations ?? passportDonations.length}
                  </span>
                </div>
                <div>
                  <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#6B6E75] block">
                    Latest Hb
                  </span>
                  <span className="font-display text-2xl font-semibold text-[#059669] tabular-nums">
                    {latestHb ? `${latestHb.hemoglobin_reading}` : '—'}
                  </span>
                  {latestHb && (
                    <span className="font-mono text-[10px] text-[#6B6E75] ml-1">
                      g/dL
                    </span>
                  )}
                </div>
              </div>
            </div>
          </Card>

          {/* Milestones & Hemoglobin History */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Award className="h-4 w-4 text-[#DC2626]" />
                  <CardTitle>Donation Milestones</CardTitle>
                </div>
                {nextMilestone && (
                  <span className="font-mono text-[11px] text-[#6B6E75] tabular-nums">
                    Next: {nextMilestone.label || nextMilestone.title}
                    {nextMilestone.remaining != null
                      ? ` (${nextMilestone.remaining} left)`
                      : ''}
                  </span>
                )}
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="text-[#6B6E75]">Progress to next tier</span>
                    <span className="font-mono font-medium text-[#1C1D20] tabular-nums">
                      {Math.round(progressPct)}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-[#F3F4F6] overflow-hidden border border-[#E5E5E5]">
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
                          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-[#E5E5E5] bg-[#F3F4F6] font-mono text-[11px] text-[#1C1D20]"
                        >
                          <span className="h-1.5 w-1.5 rounded-full bg-[#059669]" />
                          {label}
                        </span>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-xs text-[#6B6E75]">
                    Complete verified donations to unlock donor milestone certificates.
                  </p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Hemoglobin History</CardTitle>
                <span className="font-mono text-[11px] text-[#6B6E75]">
                  Threshold &ge; {minHemoglobin} g/dL
                </span>
              </CardHeader>
              <CardContent>
                {hbHistory.length === 0 ? (
                  <EmptyState
                    icon={Droplet}
                    title="No hemoglobin readings"
                    description="Hemoglobin measurements from your collections will appear here."
                  />
                ) : (
                  <div className="divide-y divide-[#E5E5E5]">
                    {hbHistory.map((reading, idx) => {
                      const val = Number(reading.value);
                      const meetsMin = val >= Number(minHemoglobin);
                      return (
                        <div
                          key={`${reading.date}-${idx}`}
                          className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-4"
                        >
                          <span className="font-mono text-xs text-[#475569] tabular-nums">
                            {formatClinicalDate(reading.date)}
                          </span>
                          <div className="flex items-center gap-3">
                            <span className="font-mono text-xs font-medium text-[#1C1D20] tabular-nums">
                              {val.toFixed(1)} g/dL
                            </span>
                            <StatusBadge
                              status={meetsMin ? 'passed' : 'warning'}
                              label={meetsMin ? 'Within range' : 'Below min'}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
