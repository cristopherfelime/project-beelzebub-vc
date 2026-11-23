interface UiIconProps {
  size?: number;
  className?: string;
}

function iconClass(className?: string): string {
  return className ? `ui-icon ${className}` : 'ui-icon';
}

export function ArrowLeftIcon({ size = 14, className }: UiIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={iconClass(className)}
      aria-hidden="true"
    >
      <path d="M12.5 8H3.5" />
      <path d="M7.5 4L3.5 8L7.5 12" />
    </svg>
  );
}

export function ArrowRightIcon({ size = 14, className }: UiIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={iconClass(className)}
      aria-hidden="true"
    >
      <path d="M3.5 8H12.5" />
      <path d="M8.5 4L12.5 8L8.5 12" />
    </svg>
  );
}

export function CheckIcon({ size = 14, className }: UiIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={iconClass(className)}
      aria-hidden="true"
    >
      <path d="M3.5 8.5L6.5 11.5L12.5 4.5" />
    </svg>
  );
}

export function XMarkIcon({ size = 14, className }: UiIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={iconClass(className)}
      aria-hidden="true"
    >
      <path d="M4 4L12 12" />
      <path d="M12 4L4 12" />
    </svg>
  );
}

export function ChevronDownIcon({ size = 14, className }: UiIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={iconClass(className)}
      aria-hidden="true"
    >
      <path d="M4 6L8 10L12 6" />
    </svg>
  );
}

export function ChevronUpIcon({ size = 14, className }: UiIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={iconClass(className)}
      aria-hidden="true"
    >
      <path d="M4 10L8 6L12 10" />
    </svg>
  );
}

export function AlertTriangleIcon({ size = 14, className }: UiIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={iconClass(className)}
      aria-hidden="true"
    >
      <path d="M8 2.5L14 13H2L8 2.5Z" />
      <path d="M8 6.5V9.2" />
      <circle cx="8" cy="11.2" r="0.6" fill="currentColor" stroke="none" />
    </svg>
  );
}
