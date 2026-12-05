export function SoldierAvatarIcon() {
  return (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden>
      <circle cx="32" cy="32" r="30" fill="#1e4f9c" />
      <ellipse cx="32" cy="38" rx="16" ry="14" fill="#f0c7a0" />
      <path d="M16 28c2-12 12-18 16-18s14 6 16 18c-4-3-10-4-16-4s-12 1-16 4z" fill="#2f6fd4" />
      <path d="M18 26c3-8 9-12 14-12s11 4 14 12" stroke="#0f2f6a" strokeWidth="3" fill="none" />
      <rect x="14" y="28" width="36" height="8" rx="4" fill="#1a1f2a" />
      <rect x="16" y="29.5" width="14" height="5" rx="2" fill="#5ad0ff" opacity="0.85" />
      <rect x="34" y="29.5" width="14" height="5" rx="2" fill="#5ad0ff" opacity="0.85" />
      <circle cx="25" cy="40" r="2" fill="#5a3a28" />
      <circle cx="39" cy="40" r="2" fill="#5a3a28" />
      <path d="M27 46c2 2 8 2 10 0" stroke="#b07a55" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function TankIcon({ color = '#fff' }: { color?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill={color} aria-hidden>
      <rect x="3" y="11" width="14" height="7" rx="1.5" />
      <rect x="5" y="8" width="8" height="4" rx="1" />
      <rect x="12" y="9" width="9" height="2" rx="1" />
      <circle cx="6" cy="19" r="1.6" />
      <circle cx="10" cy="19" r="1.6" />
      <circle cx="14" cy="19" r="1.6" />
    </svg>
  );
}

export function WalletIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect x="2" y="6" width="20" height="14" rx="3" fill="#fff" fillOpacity="0.95" />
      <path d="M2 10h20" stroke="#1d4ed8" strokeWidth="2" />
      <circle cx="17" cy="14" r="1.6" fill="#1d4ed8" />
    </svg>
  );
}

export function SettingsIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Zm8.2 2.2-1.3-.3a6.9 6.9 0 0 0-.6-1.4l.8-1.1-1.8-1.8-1.1.8c-.45-.25-.92-.45-1.4-.6l-.3-1.3h-2.6l-.3 1.3c-.48.15-.95.35-1.4.6l-1.1-.8-1.8 1.8.8 1.1c-.25.45-.45.92-.6 1.4l-1.3.3v2.6l1.3.3c.15.48.35.95.6 1.4l-.8 1.1 1.8 1.8 1.1-.8c.45.25.92.45 1.4.6l.3 1.3h2.6l.3-1.3c.48-.15.95-.35 1.4-.6l1.1.8 1.8-1.8-.8-1.1c.25-.45.45-.92.6-1.4l1.3-.3v-2.6Z" />
    </svg>
  );
}

export function ShieldIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="#fff" aria-hidden>
      <path d="M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5l-8-3Z" />
    </svg>
  );
}

export function BoostIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="#fff" aria-hidden>
      <path d="M13 2 4 14h7l-1 8 10-14h-7l0-6Z" />
    </svg>
  );
}

export function MissileIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="#fff" aria-hidden>
      <path d="M14 3c3 1 6 4 7 7l-9 9-4-1-1-4 7-11Z" />
      <path d="M5 15 3 21l6-2" stroke="#fff" strokeWidth="1.5" fill="none" />
      <circle cx="15.5" cy="8.5" r="1.3" fill="#f97316" />
    </svg>
  );
}

export function RepairIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="#fff" aria-hidden>
      <path d="M11 4h2v7h7v2h-7v7h-2v-7H4v-2h7V4Z" />
    </svg>
  );
}

export function TrophyIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="#ffc84a" aria-hidden>
      <path d="M7 4h10v2h2a3 3 0 0 1 3 3c0 3-2 5-5 5-.7 1.4-1.8 2.4-3 3v2h3v2H7v-2h3v-2c-1.2-.6-2.3-1.6-3-3-3 0-5-2-5-5a3 3 0 0 1 3-3h2V4Zm-2 2a1 1 0 0 0-1 1c0 1.8 1 3 3 3V6H5Zm11 0v3c2 0 3-1.2 3-3a1 1 0 0 0-1-1h-2Z" />
    </svg>
  );
}
