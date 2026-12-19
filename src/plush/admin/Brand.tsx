/**
 * The PLUSH logo (bear-ear gear) + wordmark, the same mark as the homepage nav
 * (src/plush/content/plush-body.html), with an "Admin" tag in place of the team number.
 */
export function BrandMark() {
  return (
    <div className="pa-brand">
      <svg className="pa-brand-mark" viewBox="0 0 32 32" aria-hidden="true">
        <ellipse className="pa-brand-ear" cx="11" cy="7.5" rx="3.2" ry="5.5" />
        <ellipse className="pa-brand-ear" cx="21" cy="7.5" rx="3.2" ry="5.5" />
        <circle className="pa-brand-gear" cx="16" cy="19" r="9.5" />
        <circle className="pa-brand-hub" cx="16" cy="19" r="3.4" />
      </svg>
      <span className="pa-brand-word">PLUSH</span>
      <span className="pa-brand-tag">Admin</span>
    </div>
  );
}
