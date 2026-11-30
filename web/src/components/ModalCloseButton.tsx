import React from 'react';

interface ModalCloseButtonProps {
  label: string;
  onClick: () => void;
  className?: string;
}

export const ModalCloseButton: React.FC<ModalCloseButtonProps> = ({ label, onClick, className = '' }) => (
  <button
    type="button"
    onClick={onClick}
    aria-label={label}
    className={`modal-close-button inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 shadow-lg transition duration-200 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300 ${className}`}
  >
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none">
      <path d="m6 6 12 12M18 6 6 18" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  </button>
);
