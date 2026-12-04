import { Link } from 'react-router-dom';

export function WorkspaceEmptyState({
  headingId,
  title,
  description,
}: {
  headingId: string;
  title: string;
  description: string;
}) {
  return (
    <div className="ws-empty-state">
      <h1
        id={headingId}
        data-route-heading="true"
        tabIndex={-1}
        className="ws-title"
      >
        {title}
      </h1>
      <p className="ws-subtitle">{description}</p>
      <div className="ws-error-box__actions">
        <Link to="/onboarding" className="cta-button cta-button--primary">
          Begin Your Journey
        </Link>
        <Link to="/demo" className="cta-button cta-button--secondary">
          Explore Demo
        </Link>
      </div>
    </div>
  );
}

export function WorkspacePlanStatus({
  loading,
  loadingLabel,
  error,
  retryLabel,
  onRetry,
}: {
  loading: boolean;
  loadingLabel: string;
  error: string | null;
  retryLabel: string;
  onRetry: () => void;
}) {
  return (
    <>
      {loading && (
        <div className="ws-loading" role="status" aria-live="polite">
          <div className="ws-loading__bar" />
          <p className="ws-loading__title">{loadingLabel}</p>
        </div>
      )}

      {error && !loading && (
        <div className="ws-error-box" role="alert">
          <p className="ws-error-box__copy">{error}</p>
          <button
            type="button"
            className="cta-button cta-button--primary"
            onClick={onRetry}
          >
            {retryLabel}
          </button>
        </div>
      )}
    </>
  );
}
