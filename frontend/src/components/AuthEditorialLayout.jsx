import BloodBridgeMark from './BloodBridgeMark';

const PORTAL_INDEX = [
  {
    key: 'donor',
    num: '01',
    title: 'Donor Portal',
    desc: 'Pre-donation clinical screening, interval tracking, and verified QR health card.',
  },
  {
    key: 'hospital_admin',
    num: '02',
    title: 'Hospital Dispatch',
    desc: 'Live regional blood stock explorer, multi-component orders, and dispatch traceability.',
  },
  {
    key: 'blood_bank_staff',
    num: '03',
    title: 'Blood Bank Operations',
    desc: 'Collection logging, TTI quarantine release, FIFO inventory, and cross-match reservations.',
  },
];

export default function AuthEditorialLayout({
  activeRoleKey,
  headline = 'Coordinated blood supply, verified from donor to ward.',
  subhead = 'Clinical inventory ledger, donor eligibility verification, and hospital dispatch traceability across connected blood banks.',
  children,
}) {
  return (
    <div className="min-h-dvh w-full bg-white grid grid-cols-1 lg:grid-cols-[55%_45%]">
      {/* Left 55% Masthead */}
      <aside className="bg-[#F3F4F6] border-b lg:border-b-0 lg:border-r border-[#E5E5E5] px-6 py-8 sm:px-12 sm:py-12 lg:px-16 lg:py-14 flex flex-col justify-between gap-10">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <BloodBridgeMark className="h-6 w-6" />
            <span className="font-display text-lg font-semibold tracking-tight text-[#1C1D20]">
              BloodBridge
            </span>
          </div>
          <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#6B6E75]">
            Clinical Network
          </span>
        </div>

        <div className="max-w-xl my-auto">
          <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-[#6B6E75] mb-3">
            00 / Hemovigilance Platform
          </p>
          <h1 className="font-display text-3xl sm:text-4xl lg:text-[42px] font-medium tracking-[-0.025em] leading-[1.12] text-[#1C1D20]">
            {headline}
          </h1>
          <p className="mt-4 text-sm sm:text-[15px] text-[#475569] leading-relaxed max-w-md">
            {subhead}
          </p>
        </div>

        <div className="border-t border-[#E5E5E5] pt-5">
          <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#6B6E75] mb-3">
            Role Index
          </p>
          <div className="divide-y divide-[#E5E5E5]">
            {PORTAL_INDEX.map((item) => {
              const active = activeRoleKey === item.key;
              return (
                <div
                  key={item.key}
                  className="py-2.5 flex items-baseline justify-between gap-4"
                >
                  <div className="flex items-baseline gap-3 min-w-0">
                    <span
                      className={[
                        'font-mono text-[11px] tabular-nums shrink-0',
                        active ? 'text-[#DC2626] font-medium' : 'text-[#6B6E75]',
                      ].join(' ')}
                    >
                      {item.num}
                    </span>
                    <div className="min-w-0">
                      <span
                        className={[
                          'text-xs font-medium',
                          active ? 'text-[#1C1D20]' : 'text-[#475569]',
                        ].join(' ')}
                      >
                        {item.title}
                      </span>
                      <p className="text-[11px] text-[#6B6E75] truncate hidden sm:block">
                        {item.desc}
                      </p>
                    </div>
                  </div>
                  {active && (
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 rounded-full bg-[#DC2626] shrink-0"
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </aside>

      {/* Right 45% Open Form Canvas */}
      <main className="bg-white px-6 py-10 sm:px-12 sm:py-12 lg:px-14 lg:py-14 flex flex-col justify-center">
        <div className="w-full max-w-[420px] mx-auto">{children}</div>
      </main>
    </div>
  );
}
