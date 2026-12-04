import React from 'react';

export interface EcosystemIconProps {
  className?: string;
}

/**
 * PROGRES official read-only shield & lock emblem.
 */
export function ProgresIcon({ className = 'h-5 w-5' }: EcosystemIconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M12 2.75L4.75 5.75V11.25C4.75 16.05 7.82 20.18 12 21.5C16.18 20.18 19.25 16.05 19.25 11.25V5.75L12 2.75Z"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        x="9"
        y="11"
        width="6"
        height="4.75"
        rx="1.25"
        fill="#EAF6EE"
        stroke="#00752E"
        strokeWidth="1.5"
      />
      <path
        d="M10.25 11V9.5C10.25 8.53 11.03 7.75 12 7.75C12.97 7.75 13.75 8.53 13.75 9.5V11"
        stroke="#00752E"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * R13 campus rooms architectural grid icon.
 */
export function R13Icon({ className = 'h-5 w-5' }: EcosystemIconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <rect
        x="3.5"
        y="3.5"
        width="17"
        height="17"
        rx="3.25"
        stroke="currentColor"
        strokeWidth="1.65"
      />
      <path
        d="M3.5 11.5H20.5M12 3.5V20.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <rect x="6" y="6" width="3.5" height="3" rx="0.75" fill="#00752E" />
      <rect x="14.5" y="14.5" width="3.5" height="3" rx="0.75" fill="#D97706" />
    </svg>
  );
}

/**
 * Supabase emerald geometric bolt icon.
 */
export function SupabaseIcon({ className = 'h-5 w-5' }: EcosystemIconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M13.25 3.25L5.5 13.5H11.5L10.75 20.75L18.5 10.5H12.5L13.25 3.25Z"
        fill="#EAF6EE"
        stroke="#00752E"
        strokeWidth="1.65"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Apple-style .ics calendar badge icon.
 */
export function CalendarIcsIcon({ className = 'h-5 w-5' }: EcosystemIconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <rect
        x="3.5"
        y="4.75"
        width="17"
        height="15.75"
        rx="3.25"
        stroke="currentColor"
        strokeWidth="1.65"
      />
      <path
        d="M3.5 9.25H20.5"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <path
        d="M8 3V6M16 3V6"
        stroke="#DC220B"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
      <rect x="7" y="12" width="3" height="2.5" rx="0.6" fill="#00752E" />
      <rect x="11.5" y="12" width="5.5" height="2.5" rx="0.6" fill="currentColor" fillOpacity="0.22" />
      <rect x="7" y="16" width="6.5" height="2" rx="0.6" fill="currentColor" fillOpacity="0.22" />
    </svg>
  );
}

/**
 * Swagger / OpenAPI curly braces {} mark.
 */
export function OpenApiIcon({ className = 'h-5 w-5' }: EcosystemIconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M8.5 5.25C7.12 5.25 6.5 6.05 6.5 7.35V9.65C6.5 10.8 5.75 11.65 4.75 12C5.75 12.35 6.5 13.2 6.5 14.35V16.65C6.5 17.95 7.12 18.75 8.5 18.75"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M15.5 5.25C16.88 5.25 17.5 6.05 17.5 7.35V9.65C17.5 10.8 18.25 11.65 19.25 12C18.25 12.35 17.5 13.2 17.5 14.35V16.65C17.5 17.95 16.88 18.75 15.5 18.75"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="12" r="2" fill="#00752E" />
    </svg>
  );
}

/**
 * Clean minimalist Docker container-whale SVG.
 */
export function DockerIcon({ className = 'h-5 w-5' }: EcosystemIconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <rect x="6" y="8.25" width="2.75" height="2.5" rx="0.5" stroke="#00752E" strokeWidth="1.4" />
      <rect x="9.75" y="8.25" width="2.75" height="2.5" rx="0.5" stroke="#00752E" strokeWidth="1.4" />
      <rect x="13.5" y="8.25" width="2.75" height="2.5" rx="0.5" stroke="#00752E" strokeWidth="1.4" />
      <rect x="9.75" y="4.75" width="2.75" height="2.5" rx="0.5" stroke="#00752E" strokeWidth="1.4" />
      <path
        d="M3.25 13C3.25 13 3.45 18.5 9.75 18.5C15.15 18.5 18.1 15.85 19.35 12.6C20.2 12.65 21.1 12.25 21.5 11.45C20.85 11.05 19.95 11.05 19.35 11.35C19.15 10.55 18.6 9.8 17.85 9.5C17.4 10.35 17.55 11.45 18 12.25C17.5 12.8 16.45 13 15.5 13H3.25Z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="7.75" cy="15.25" r="0.75" fill="currentColor" />
    </svg>
  );
}

/**
 * Option-03 framing brackets + QR micro-grid icon.
 */
export function QrPwaIcon({ className = 'h-5 w-5' }: EcosystemIconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      {/* Top-right Option-03 bracket */}
      <path
        d="M13.5 3.75H18.25C19.35 3.75 20.25 4.65 20.25 5.75V10.5"
        stroke="#00752E"
        strokeWidth="1.85"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Bottom-left Option-03 bracket */}
      <path
        d="M3.75 13.5V18.25C3.75 19.35 4.65 20.25 5.75 20.25H10.5"
        stroke="#00752E"
        strokeWidth="1.85"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* QR micro-grid */}
      <rect x="7" y="7" width="3.5" height="3.5" rx="0.75" stroke="currentColor" strokeWidth="1.5" />
      <rect x="13.5" y="13.5" width="3.5" height="3.5" rx="0.75" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="12" cy="12" r="1.45" fill="#DC220B" />
      <rect x="13.75" y="7.25" width="2.25" height="2.25" rx="0.5" fill="currentColor" />
      <rect x="8" y="14.5" width="2.25" height="2.25" rx="0.5" fill="currentColor" />
    </svg>
  );
}
