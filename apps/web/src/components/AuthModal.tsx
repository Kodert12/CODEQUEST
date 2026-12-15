import { useState } from 'react';
import { X, ShieldCheck, Loader2 } from 'lucide-react';
import { api, setStoredToken, type User } from '../lib/api';

interface AuthModalProps {
  open: boolean;
  isGuestUpgrade: boolean;
  onClose: () => void;
  onSuccess: (user: User) => void;
}

export function AuthModal({ open, isGuestUpgrade, onClose, onSuccess }: AuthModalProps) {
  const [mode, setMode] = useState<'register' | 'login'>('register');
  const [name, setName] = useState('');
  const [handle, setHandle] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res =
        mode === 'register'
          ? await api.register(email, password, name, handle || undefined)
          : await api.login(email, password);
      setStoredToken(res.token);
      onSuccess(res.user);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo completar la operación');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Cuenta de CodeQuest"
    >
      <div className="cq-card w-full max-w-md p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div
              className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider"
              style={{ color: 'var(--accent)' }}
            >
              <ShieldCheck className="h-4 w-4" />
              {mode === 'register' && isGuestUpgrade ? 'Sincronizar sesión invitado' : 'Cuenta Cloud'}
            </div>
            <h2 className="mt-1 text-xl font-bold" style={{ color: 'var(--text)' }}>
              {mode === 'register' ? 'Guarda tu progreso y certificados' : 'Inicia sesión'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 transition"
            style={{ color: 'var(--dim)' }}
            aria-label="Cerrar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {mode === 'register' && isGuestUpgrade && (
          <p className="mt-2 text-xs leading-relaxed" style={{ color: 'var(--dim)' }}>
            Todo el código, tests aprobados y certificados de tu sesión actual se transferirán automáticamente a tu cuenta.
          </p>
        )}

        <div
          className="mt-4 grid grid-cols-2 gap-1 rounded-xl p-1 text-sm"
          style={{ backgroundColor: 'var(--panel)', border: '1px solid var(--line)' }}
        >
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError('');
            }}
            className="rounded-lg py-1.5 font-semibold transition"
            style={
              mode === 'register'
                ? { backgroundColor: 'var(--tint)', color: 'var(--accent)' }
                : { color: 'var(--dim)' }
            }
          >
            Crear cuenta
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError('');
            }}
            className="rounded-lg py-1.5 font-semibold transition"
            style={
              mode === 'login'
                ? { backgroundColor: 'var(--tint)', color: 'var(--accent)' }
                : { color: 'var(--dim)' }
            }
          >
            Ya tengo cuenta
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
          {mode === 'register' && (
            <>
              <div>
                <label className="mb-1 block text-xs font-semibold" style={{ color: 'var(--dim)' }}>
                  Nombre completo
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ej. Ana Mendoza"
                  className="cq-input w-full px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold" style={{ color: 'var(--dim)' }}>
                  Handle público <span className="opacity-70">(opcional)</span>
                </label>
                <input
                  type="text"
                  value={handle}
                  onChange={(e) => setHandle(e.target.value)}
                  placeholder="ana_dev"
                  className="cq-input w-full px-3 py-2 font-mono text-sm"
                />
              </div>
            </>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold" style={{ color: 'var(--dim)' }}>
              Correo electrónico
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="dev@ejemplo.com"
              className="cq-input w-full px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold" style={{ color: 'var(--dim)' }}>
              Contraseña
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Mínimo 6 caracteres"
              className="cq-input w-full px-3 py-2 text-sm"
            />
          </div>

          {error && (
            <div
              className="rounded-xl px-3 py-2 text-xs"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--red) 14%, transparent)',
                border: '1px solid color-mix(in srgb, var(--red) 35%, transparent)',
                color: 'var(--red)',
              }}
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="cq-btn-primary flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold disabled:opacity-50"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            {mode === 'register' ? 'Guardar cuenta en la nube' : 'Entrar a CodeQuest'}
          </button>
        </form>
      </div>
    </div>
  );
}
