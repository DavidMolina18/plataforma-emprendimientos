const highlights = [
  'Connect entrepreneurs with attendees in one place',
  'Marketplace-intent signals for early demand discovery',
  'Business profiles ready to grow with the platform',
];

export default function LandingPage() {
  return (
    <main className="hero">
      <h1>Plataforma Emprendimientos</h1>
      <p className="hero-copy">
        A starting point for a platform where entrepreneurs publish their
        businesses and attendees discover services around the events they join.
      </p>
      <ul>
        {highlights.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      <button type="button" className="cta-button">
        Get started
      </button>
    </main>
  );
}
