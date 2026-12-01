import { ArrowLeft } from 'lucide-react';
import { Link, useSearchParams } from 'react-router';
import { RETURN_PARAM, safeReturn } from './payroll/reviewTargets';

/**
 * "← Quay lại Rà soát lương" (or chấm công): shown only when a link from Rà soát opened this place (`?quay-lai=`), on the page
 * and inside the dialog or drawer over it, so HR is never left far from the list after a fix.
 */
export function ReturnToReview({ className = '' }: { className?: string }) {
  const [params] = useSearchParams();
  const back = safeReturn(params.get(RETURN_PARAM));
  if (!back) return null;
  return (
    <Link
      to={back}
      className={`inline-flex min-h-11 w-fit items-center gap-1.5 rounded-md border border-blue-200 bg-blue-50 px-3 text-sm font-semibold text-blue-800 no-underline hover:bg-blue-100 sm:min-h-9 ${className}`}
    >
      <ArrowLeft aria-hidden="true" className="size-4" />
      {back.startsWith('/hr/cham-cong') ? 'Quay lại Rà soát chấm công' : 'Quay lại Rà soát lương'}
    </Link>
  );
}
