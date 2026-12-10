import React from 'react';

export const DokaanSathiLogo: React.FC<{ size?: number; className?: string }> = ({
  size = 34,
  className = '',
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 40 40"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    {/* Chat bubble body */}
    <path
      d="M7 14C7 9.58172 10.5817 6 15 6H25C29.4183 6 33 9.58172 33 14V23C33 27.4183 29.4183 31 25 31H15L9 36V30.1C7.74 28.6 7 26.7 7 24.6V14Z"
      fill="#006A4E"
    />
    {/* Minimalist storefront awning scallops */}
    <path
      d="M11 15C11 16.6569 12.3431 18 14 18C15.6569 18 17 16.6569 17 15C17 16.6569 18.3431 18 20 18C21.6569 18 23 16.6569 23 15C23 16.6569 24.3431 18 26 18C27.6569 18 29 16.6569 29 15L27.5 11H12.5L11 15Z"
      fill="#FFFFFF"
    />
    {/* Storefront counter line */}
    <rect x="13" y="20" width="14" height="5" rx="1.5" fill="#EDF2EE" />
    {/* Accent crimson notification dot */}
    <circle cx="31" cy="10" r="4" fill="#E63950" stroke="#EDF2EE" strokeWidth="1.5" />
  </svg>
);
