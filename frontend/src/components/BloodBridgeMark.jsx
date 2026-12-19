export default function BloodBridgeMark({ className = 'h-7 w-7' }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="32" height="32" rx="8" fill="#DC2626" />
      <path
        d="M16 6.5C16 6.5 9.75 13.7 9.75 18.25C9.75 21.7 12.55 24.5 16 24.5C19.45 24.5 22.25 21.7 22.25 18.25C22.25 13.7 16 6.5 16 6.5Z"
        fill="#FFFFFF"
      />
      <path
        d="M16 14.25V20.25M13 17.25H19"
        stroke="#DC2626"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
    </svg>
  );
}
