const boundaries = ['Users & Access', 'Game & Templates', 'Moderation', 'Finance & Audit'];

export default function AdminFoundationPage() {
  return (
    <main className="admin-shell">
      <aside>
        <span className="brand-mark">TP</span>
        <p>ADMIN SYSTEM</p>
      </aside>
      <section className="content">
        <span className="eyebrow">FOUNDATION / VSL-00</span>
        <h1>System boundaries are ready.</h1>
        <p className="lead">Các module quản trị sẽ được kích hoạt từ contract và permission của backend.</p>
        <div className="boundary-grid">
          {boundaries.map((boundary, index) => (
            <article key={boundary}>
              <span>0{index + 1}</span>
              <strong>{boundary}</strong>
              <small>Scaffolded</small>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}

