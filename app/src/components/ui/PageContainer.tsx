import type { ReactNode } from 'react';
import { useAppDefaults } from '@/hooks/useAppDefaults';

interface PageContainerProps {
  children: ReactNode;
  className?: string;
  /** Apply default top/bottom mobile safe-area padding (useful on standalone routes outside MainLayout) */
  safeArea?: boolean;
  /** Wrap content in a centered max-width container */
  maxWidthClass?: string;
}

/**
 * Standard Light/Dark-aware, responsive page shell for standalone and newly created pages.
 * Automatically activates Sound It surface tokens, horizontal overflow protection, and safe-area padding.
 */
export function PageContainer({
  children,
  className = '',
  safeArea = true,
  maxWidthClass,
}: PageContainerProps) {
  // Subscribe to active theme & language so any nested components stay reactive
  useAppDefaults();

  return (
    <div
      className={`min-h-dvh w-full max-w-full min-w-0 overflow-x-clip bg-[#F4F6F0] dark:bg-[#060D06] text-[#060D06] dark:text-white transition-colors duration-200 ${
        safeArea ? 'safe-area-pt safe-area-pb' : ''
      } ${className}`}
    >
      {maxWidthClass ? (
        <div className={`${maxWidthClass} mx-auto w-full min-w-0`}>{children}</div>
      ) : (
        children
      )}
    </div>
  );
}

export default PageContainer;
