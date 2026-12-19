import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

export default function PasswordInput({
  id,
  value,
  onChange,
  placeholder = 'Enter password',
  required = false,
  autoComplete = 'current-password',
  className = '',
  ...props
}) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative">
      <input
        id={id}
        type={visible ? 'text' : 'password'}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        required={required}
        autoComplete={autoComplete}
        className={[
          'w-full h-10 pl-3.5 pr-10 rounded-lg border border-[#E5E5E5] bg-white text-sm text-[#1C1D20]',
          'placeholder:text-[#6B6E75] transition-colors',
          'focus:outline-none focus:border-[#1C1D20] focus:ring-1 focus:ring-[#1C1D20]/15',
          className,
        ]
          .filter(Boolean)
          .join(' ')}
        {...props}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? 'Hide password' : 'Show password'}
        aria-pressed={visible}
        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-[#6B6E75] hover:text-[#1C1D20] hover:bg-[#F3F4F6] transition-colors cursor-pointer"
      >
        {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}
