export default function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className = '',
}) {
  return (
    <div
      className={[
        'flex flex-col items-center justify-center text-center py-12 px-4',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {Icon && (
        <div className="h-10 w-10 rounded-full bg-[#F3F4F6] border border-[#E5E5E5] flex items-center justify-center text-[#6B6E75] mb-3">
          <Icon className="h-4 w-4" strokeWidth={1.75} />
        </div>
      )}
      <h4 className="font-display text-sm font-semibold text-[#1C1D20]">{title}</h4>
      {description && (
        <p className="mt-1 text-xs text-[#6B6E75] max-w-xs leading-relaxed">
          {description}
        </p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
