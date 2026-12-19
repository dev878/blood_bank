export function Card({ className = '', children, ...props }) {
  return (
    <div
      className={[
        'bg-white border border-[#E5E5E5] rounded-xl shadow-none',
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
        'px-5 py-4 border-b border-[#E5E5E5] flex items-center justify-between gap-3',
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
    <h3
      className={[
        'font-display text-[15px] font-semibold text-[#1C1D20] tracking-tight',
        className,
      ].join(' ')}
    >
      {children}
    </h3>
  );
}

export function CardDescription({ className = '', children }) {
  return (
    <p className={['text-xs text-[#6B6E75] mt-0.5', className].join(' ')}>
      {children}
    </p>
  );
}

export function CardContent({ className = '', children }) {
  return <div className={['p-5', className].join(' ')}>{children}</div>;
}

export default Card;
