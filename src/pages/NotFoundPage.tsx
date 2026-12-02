import { useEffect } from 'react';
import { Link } from 'react-router-dom';

export function NotFoundPage() {
  useEffect(() => {
    document.title = 'Page Not Found — CareerOS';
  }, []);

  return (
    <section className="foundation-route" aria-labelledby="not-found-heading">
      <p className="foundation-route__eyebrow">404</p>
      <h1
        id="not-found-heading"
        data-route-heading="true"
        tabIndex={-1}
        className="foundation-route__title"
      >
        Route not found.
      </h1>
      <p className="foundation-route__description">
        The requested CareerOS path does not exist yet.
      </p>
      <div className="foundation-route__actions">
        <Link to="/" className="cta-button cta-button--primary">
          <span>Return Home</span>
        </Link>
      </div>
    </section>
  );
}
