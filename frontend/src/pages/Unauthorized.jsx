export default function Unauthorized() {
  return (
    <div className="auth-container">
      <div className="auth-card" style={{ textAlign: "center" }}>
        <div style={{ fontSize: "4rem", marginBottom: "1rem" }}>?</div>
        <h1 style={{ fontSize: "1.5rem", fontWeight: 700, marginBottom: "0.5rem" }}>Access Denied</h1>
        <p style={{ color: "var(--text-muted)", marginBottom: "1.5rem" }}>
          You do not have permission to view this page.
        </p>
        <a href="/" className="btn btn-primary">Go Home</a>
      </div>
    </div>
  );
}
