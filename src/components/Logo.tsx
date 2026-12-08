export default function Logo({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 40 40" aria-hidden="true">
      <rect x="3" y="5" width="34" height="30" rx="5" fill="#6d28d9" />
      <rect x="7" y="9" width="12" height="22" rx="2" fill="#1a1433" stroke="#facc15" strokeWidth="1.5" />
      <rect x="21" y="9" width="12" height="22" rx="2" fill="#1a1433" stroke="#facc15" strokeWidth="1.5" />
      <circle cx="13" cy="20" r="3" fill="#facc15" />
      <circle cx="27" cy="20" r="3" fill="#facc15" />
    </svg>
  );
}
