import { useState, useEffect } from 'react';
import { Droplet, HeartPulse } from 'lucide-react';
import * as donationAPI from '../../api/donation';
import { Card } from '../../components/ui/Card';
import EmptyState from '../../components/ui/EmptyState';
import StatusBadge from '../../components/ui/StatusBadge';
import { AlertBanner } from '../../components/ui/FormControls';

export default function DonorHistory() {
  const [donations, setDonations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const res = await donationAPI.list({});
        if (!active) return;
        setDonations(res.donations || []);
      } catch (err) {
        if (active) {
          setError(err.response?.data?.error || 'Failed to load donation history.');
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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0F172A] tracking-tight">
          Donation History
        </h1>
        <p className="text-sm text-[#64748B] mt-0.5">
          Chronological record of your verified blood donations and hemoglobin screenings
        </p>
      </div>

      {error && <AlertBanner tone="error">{error}</AlertBanner>}

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-20 rounded-xl bg-white border border-[#E2E8F0] animate-pulse"
            />
          ))}
        </div>
      ) : donations.length === 0 ? (
        <Card>
          <EmptyState
            icon={Droplet}
            title="No donations recorded yet"
            description="Your verified donation records and hemoglobin readings will appear here after your first collection."
          />
        </Card>
      ) : (
        <div className="space-y-3">
          {donations.map((d, index) => (
            <Card
              key={d.id}
              className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="flex items-center gap-4 min-w-0">
                <div className="h-11 w-11 rounded-xl bg-[#FEF2F2] border border-red-200 text-[#DC2626] font-bold text-sm flex items-center justify-center shrink-0 tabular-nums">
                  #{donations.length - index}
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[#0F172A]">
                      {new Date(d.donation_date).toLocaleDateString('en-US', {
                        year: 'numeric',
                        month: 'long',
                        day: 'numeric',
                      })}
                    </span>
                    <StatusBadge
                      status="info"
                      label={d.donation_type || 'voluntary'}
                    />
                  </div>
                  <p className="text-xs text-[#64748B] mt-1 tabular-nums">
                    <span className="font-semibold text-[#DC2626]">
                      {d.blood_type}
                    </span>{' '}
                    &middot; {d.units} {Number(d.units) === 1 ? 'unit' : 'units'} collected
                    {d.blood_bank_name ? ` · ${d.blood_bank_name}` : ''}
                  </p>
                </div>
              </div>

              {d.hemoglobin_reading != null && (
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] self-start sm:self-center">
                  <HeartPulse className="h-4 w-4 text-[#059669]" />
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-[#64748B]">
                      Hemoglobin
                    </div>
                    <div className="text-xs font-semibold text-[#059669] tabular-nums">
                      {d.hemoglobin_reading} g/dL
                    </div>
                  </div>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
