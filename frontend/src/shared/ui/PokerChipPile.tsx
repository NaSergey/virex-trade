import styles from './poker-chip-pile.module.css';

export function PokerChipPile({
  value,
  count,
  showValue = true,
  label,
}: {
  value: number;
  count: number;
  showValue?: boolean;
  label: string;
}) {
  const chips = Math.max(1, Math.floor(count));

  return (
    <svg
      className={styles.chip}
      data-value={value}
      viewBox={`0 0 120 ${64 + chips * 12}`}
      role="img"
      aria-label={label}
    >
      <ellipse cx="60" cy={36 + chips * 12} rx="59" ry="27" fill="#071e17" />
      {Array.from({ length: chips }, (_, index) => (
        <g key={index} transform={`translate(0 ${(chips - index - 1) * 12})`}>
          <path d="M4 30v12a56 24 0 0 0 112 0V30Z" fill="currentColor" />
          <path d="M4 30v12a56 24 0 0 0 112 0V30Z" fill="#0003" />
          <path d="M10 39v12l7 5V44z M31 49v12l11 3V52z M53 53v12h14V53z M78 52v12l11-3V49z M103 44v12l7-5V39z" fill="#fff9e9" />
          <path d="M4 42a56 24 0 0 0 112 0" fill="none" stroke="#090d11" strokeWidth="2" />
        </g>
      ))}
      <ellipse cx="60" cy="30" rx="56" ry="24" fill="currentColor" stroke="#fff8" />
      <ellipse
        cx="60"
        cy="30"
        rx="50"
        ry="50"
        fill="none"
        stroke="#fff9e9"
        strokeWidth="10"
        strokeDasharray="12 19.416"
        strokeDashoffset="6"
        transform="translate(0 17.4) scale(1 .42)"
      />
      <ellipse cx="60" cy="30" rx="39" ry="16" fill="#0002" stroke="#fffb" />
      {showValue && (
        <text x="60" y="37" textAnchor="middle" fill="white" fontSize="22" fontWeight="bold">
          {value}
        </text>
      )}
    </svg>
  );
}
