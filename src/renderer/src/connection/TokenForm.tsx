import { useState } from 'react';
import { FAILURE_MESSAGES } from './messages.ts';
import { FIELD, PRIMARY } from './ui.ts';

export function TokenForm({ submitLabel }: { submitLabel: string }) {
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function submit() {
    setBusy(true);
    setError(undefined);
    try {
      const result = await window.api.connect(token);
      if (result.ok) setToken('');
      else setError(FAILURE_MESSAGES[result.reason]);
    } catch {
      setError('No se pudo comprobar el token. Vuelve a intentarlo.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <label className="flex flex-col gap-2">
        Token del bot
        <input
          type="password"
          autoComplete="off"
          spellCheck={false}
          maxLength={300}
          className={FIELD}
          value={token}
          disabled={busy}
          aria-invalid={error !== undefined}
          aria-describedby="token-help"
          onChange={(event) => {
            setToken(event.target.value);
          }}
        />
      </label>
      <p id="token-help" className="text-sm text-muted">
        Se guarda cifrado en este equipo. No lo compartas: da control total sobre el bot.
      </p>
      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
      <button type="submit" className={`${PRIMARY} self-start`} disabled={busy || !token.trim()}>
        {busy ? 'Comprobando…' : submitLabel}
      </button>
    </form>
  );
}
