import { Link } from 'react-router';

export function NotFoundPage() {
  return (
    <main style={{ padding: 16 }}>
      <h1>Page not found</h1>
      <Link to="/">Back to the start</Link>
    </main>
  );
}
