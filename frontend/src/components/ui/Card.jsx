export function Card({ className = '', children, ...props }) {
  return (
    <div
      className={[
        'bg-white border border-[#E2E8F0] rounded-xl shadow-[var(--shadow-card)]',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({ className = '', children }) {
  return (
    <div
      className={[
        'px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between gap-3',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {children}
    </div>
  );
}

export function CardTitle({ className = '', children }) {
  return (
    <h3 className={['text-base font-semibold text-[#0F172A] tracking-tight', className].join(' ')}>
      {children}
    </h3>
  );
}

export function CardDescription({ className = '', children }) {
  return (
    <p className={['text-xs text-[#64748B] mt-0.5', className].join(' ')}>
      {children}
    </p>
  );
}

export function CardContent({ className = '', children }) {
  return <div className={['p-5', className].join(' ')}>{children}</div>;
}

export default Card;
