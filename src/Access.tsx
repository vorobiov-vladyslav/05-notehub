import { useEffect, useState, type FormEvent } from 'react';
import axios from 'axios';
import App from './components/App/App';
export default function Access() {
  const [authorized, setAuthorized] = useState(false);
  const [checking, setChecking] = useState(true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    void axios
      .get('/api/session', { signal: controller.signal, timeout: 5000 })
      .then(() => setAuthorized(true))
      .catch(() => {})
      .finally(() => {
        if (!controller.signal.aborted) setChecking(false);
      });
    return () => controller.abort();
  }, []);
  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError('');
    const code = new FormData(event.currentTarget).get('code');
    try {
      await axios.post('/api/session', { code }, { timeout: 5000 });
      setAuthorized(true);
    } catch {
      setError('Access unavailable. Check the review code and try again.');
    } finally {
      setPending(false);
    }
  }
  if (checking) return <p role="status">Checking access…</p>;
  if (authorized) return <App />;
  return (
    <main style={{ maxWidth: 420, margin: '4rem auto', padding: '1rem' }}>
      <h1>NoteHub review</h1>
      <p>Enter the review code to access the shared homework workspace.</p>
      <form onSubmit={signIn}>
        <label htmlFor="review-code">Review code</label>{' '}
        <input
          id="review-code"
          name="code"
          type="password"
          required
          maxLength={256}
          autoComplete="off"
        />{' '}
        <button type="submit" disabled={pending}>
          Sign in
        </button>
      </form>
      {error && <p role="alert">{error}</p>}
    </main>
  );
}
