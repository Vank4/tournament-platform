const services = [
  ['API', 'Health contract ready'],
  ['Worker', 'Bootstrap ready'],
  ['Realtime', 'Gateway ready'],
] as const;

export default function OperatorFoundationPage() {
  return (
    <main className="shell">
      <header className="topbar">
        <div>
          <span className="eyebrow">MISSION CONTROL</span>
          <h1>Operator Foundation</h1>
        </div>
        <span className="status"><i /> VSL-00</span>
      </header>

      <section className="grid" aria-label="Trạng thái dịch vụ">
        {services.map(([name, detail]) => (
          <article className="service-card" key={name}>
            <span>{name}</span>
            <strong>{detail}</strong>
          </article>
        ))}
      </section>

      <section className="notice">
        <span className="notice-icon">01</span>
        <div>
          <h2>Không có attention item</h2>
          <p>Dashboard nghiệp vụ sẽ được bổ sung theo vertical slice và contract đã duyệt.</p>
        </div>
      </section>
    </main>
  );
}

