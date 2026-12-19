export default function BloodBridgeMark({ className = 'h-6 w-6' }) {
  return (
    <svg
      viewBox="0 0 28 28"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M14 2.75C14 2.75 6.25 11.4 6.25 17.25C6.25 21.53 9.72 25 14 25C18.28 25 21.75 21.53 21.75 17.25C21.75 11.4 14 2.75 14 2.75Z"
        stroke="#1C1D20"
        strokeWidth="1.65"
        strokeLinejoin="round"
      />
      <path
        d="M14 13.75V20.25M10.75 17H17.25"
        stroke="#DC2626"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}
