'use client';

import React from 'react';

interface LoadingButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  isLoading?: boolean;
  loadingText?: string;
  variant?: 'primary' | 'secondary' | 'danger' | 'warning' | 'ghost';
  icon?: React.ReactNode;
  children: React.ReactNode;
}

export function LoadingButton({
  isLoading = false,
  loadingText,
  variant = 'primary',
  icon,
  children,
  className = '',
  disabled,
  ...props
}: LoadingButtonProps) {
  const isDisabled = disabled || isLoading;

  return (
    <button
      {...props}
      disabled={isDisabled}
      className={`esports-loading-btn btn-${variant} ${isLoading ? 'is-loading' : ''} ${className}`}
    >
      {isLoading ? (
        <span className="btn-spinner-wrap">
          <svg className="btn-spinner" viewBox="0 0 24 24" fill="none">
            <circle
              className="spinner-track"
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="3"
            />
            <path
              className="spinner-head"
              fill="currentColor"
              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
            />
          </svg>
          <span className="btn-loading-label">{loadingText || children}</span>
        </span>
      ) : (
        <span className="btn-inner">
          {icon && <span className="btn-icon">{icon}</span>}
          <span className="btn-label">{children}</span>
        </span>
      )}
    </button>
  );
}
