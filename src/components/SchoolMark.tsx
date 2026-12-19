export function SchoolMark({
  light = false,
  large = false,
}: {
  light?: boolean;
  large?: boolean;
}) {
  return (
    <span
      aria-hidden="true"
      className={[
        "inline-flex shrink-0 items-center justify-center rounded-[12px] border",
        large ? "h-14 w-14" : "h-9 w-9",
        light
          ? "border-white/20 bg-white/10 text-white"
          : "border-forest/15 bg-forest text-white",
      ].join(" ")}
    >
      <svg
        viewBox="0 0 32 32"
        className={large ? "h-8 w-8" : "h-5 w-5"}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M5 21.5c3.8-6.4 7.5-9.5 11-9.5s7.2 3.1 11 9.5"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
        <path
          d="M5 21.5h22M9.5 21.5v3M22.5 21.5v3"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
        <circle cx="16" cy="7.5" r="2.2" fill="#e2a23a" />
      </svg>
    </span>
  );
}
