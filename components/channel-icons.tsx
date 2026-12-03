export function ChannelIcon({ channel, size = 16 }: { channel: string; size?: number }) {
  const key = channel.toLowerCase();
  if (key === "reddit") {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill="none">
        <circle cx="12" cy="12" r="11" fill="#FF4500" />
        <path
          d="M17.5 12.2c0-.8-.7-1.4-1.5-1.4-.4 0-.8.2-1 .4-1-.7-2.3-1.1-3.8-1.2l.7-3 2.1.5a1 1 0 1 0 .2-.9l-2.5-.6a.4.4 0 0 0-.5.3l-.8 3.6c-1.5.1-2.9.5-3.9 1.2-.3-.2-.6-.4-1-.4-.8 0-1.5.6-1.5 1.4 0 .6.3 1.1.9 1.3v.4c0 2 2.4 3.6 5.4 3.6s5.4-1.6 5.4-3.6v-.4c.5-.2.8-.7.8-1.2Zm-8 1.1a.9.9 0 1 1 0-1.8.9.9 0 0 1 0 1.8Zm5 2.4c-.6.6-1.6.9-2.5.9s-1.9-.3-2.5-.9a.35.35 0 0 1 .5-.5c.5.5 1.3.7 2 .7s1.5-.2 2-.7a.35.35 0 1 1 .5.5Zm-.1-1.5a.9.9 0 1 1 0-1.8.9.9 0 0 1 0 1.8Z"
          fill="#fff"
        />
      </svg>
    );
  }
  if (key === "x") {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill="none">
        <rect width="24" height="24" rx="12" fill="#101010" />
        <path
          d="M16.9 6.5h2l-4.4 5 5.1 6.8h-4l-3.1-4.1-3.6 4.1h-2l4.7-5.4L6.7 6.5h4.1l2.8 3.7 3.3-3.7Zm-.7 10.6h1.1L10.1 7.6H8.9l7.3 9.5Z"
          fill="#fff"
        />
      </svg>
    );
  }
  if (key === "linkedin") {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill="none">
        <rect width="24" height="24" rx="6" fill="#0A66C2" />
        <path
          d="M7.5 9.8h2.2v7.1H7.5V9.8Zm1.1-3.5a1.3 1.3 0 1 1 0 2.6 1.3 1.3 0 0 1 0-2.6Zm3.1 3.5h2.1v1c.4-.7 1.3-1.2 2.4-1.2 1.9 0 3 1.2 3 3.4v3.9H17v-3.5c0-1.1-.4-1.8-1.4-1.8-.9 0-1.6.6-1.6 1.8v3.5h-2.3V9.8Z"
          fill="#fff"
        />
      </svg>
    );
  }
  if (key === "facebook") {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill="none">
        <circle cx="12" cy="12" r="11" fill="#1877F2" />
        <path
          d="M13.6 19v-6.2h2.1l.3-2.4h-2.4V8.9c0-.7.2-1.2 1.2-1.2H16V5.5c-.3 0-1-.1-1.9-.1-1.9 0-3.2 1.1-3.2 3.3v1.7H8.8v2.4h2.1V19h2.7Z"
          fill="#fff"
        />
      </svg>
    );
  }
  if (key === "instagram") {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill="none">
        <rect width="24" height="24" rx="6" fill="#E1306C" />
        <rect x="6" y="6" width="12" height="12" rx="3.5" stroke="#fff" strokeWidth="1.7" />
        <circle cx="12" cy="12" r="2.7" stroke="#fff" strokeWidth="1.7" />
        <circle cx="15.8" cy="8.2" r="0.9" fill="#fff" />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill="none">
      <rect width="24" height="24" rx="6" fill="#FF0000" />
      <path d="M10 8.5 16 12l-6 3.5V8.5Z" fill="#fff" />
    </svg>
  );
}

export function StatusCheckIcon({ active }: { active: boolean }) {
  if (active) {
    return (
      <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true" fill="none">
        <circle cx="8" cy="8" r="7" fill="#16794c" />
        <path d="M5 8.2 7 10.2 11.2 6" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true" fill="none">
      <circle cx="8" cy="8" r="6.5" stroke="#9aa79f" strokeWidth="1.4" />
      <circle cx="8" cy="8" r="2" fill="#9aa79f" />
    </svg>
  );
}
