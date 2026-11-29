/** Grey placeholder shapes shown while data loads, so the page does not jump. */
export function SkeletonCards({ count = 6 }) {
  return (
    <div className="worker-grid" aria-busy="true" aria-live="polite">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="skeleton-card">
          <span className="sk sk-circle" />
          <span className="sk-lines">
            <span className="sk sk-line" style={{ width: `${55 + ((i * 17) % 30)}%` }} />
            <span className="sk sk-line sk-short" />
          </span>
        </div>
      ))}
    </div>
  );
}

export function SkeletonRows({ count = 5 }) {
  return (
    <div className="skeleton-rows" aria-busy="true" aria-live="polite">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="skeleton-row">
          <span className="sk sk-line" style={{ width: '22%' }} />
          <span className="sk sk-pill" />
          <span className="sk sk-line" style={{ width: `${25 + ((i * 13) % 25)}%` }} />
        </div>
      ))}
    </div>
  );
}

export function SkeletonProfile() {
  return (
    <div className="profile skeleton-profile" aria-busy="true">
      <div className="profile-main">
        <span className="sk sk-circle sk-lg" />
        <span className="sk-lines">
          <span className="sk sk-line sk-title" />
          <span className="sk sk-line" style={{ width: '70%' }} />
          <span className="sk sk-line sk-short" />
        </span>
      </div>
    </div>
  );
}
