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
      <div className="w-full max-w-md rounded-xl border border-white/10 bg-[#111620] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-sky-400">
              <ShieldCheck className="h-4 w-4" />
              {mode === 'register' && isGuestUpgrade ? 'Sincronizar sesión invitado' : 'Cuenta Cloud'}
            </div>
            <h2 className="mt-1 text-xl font-semibold text-slate-100">
              {mode === 'register' ? 'Guarda tu progreso y certificados' : 'Inicia sesión'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/5 hover:text-slate-100"
            aria-label="Cerrar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {mode === 'register' && isGuestUpgrade && (
          <p className="mt-2 text-xs leading-relaxed text-slate-400">
            Todo el código, tests aprobados y certificados de tu sesión actual se transferirán automáticamente a tu cuenta.
          </p>
        )}

        <div className="mt-4 grid grid-cols-2 gap-1 rounded-lg border border-white/10 bg-[#0b0e14] p-1 text-sm">
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError('');
            }}
            className={`rounded-md py-1.5 font-medium transition ${
              mode === 'register' ? 'bg-[#1a2232] text-slate-100' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Crear cuenta
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError('');
            }}
            className={`rounded-md py-1.5 font-medium transition ${
              mode === 'login' ? 'bg-[#1a2232] text-slate-100' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Ya tengo cuenta
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
          {mode === 'register' && (
            <>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">Nombre completo</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ej. Ana Mendoza"
                  className="w-full rounded-lg border border-white/10 bg-[#0b0e14] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">
                  Handle público <span className="text-slate-500">(opcional)</span>
                </label>
                <input
                  type="text"
                  value={handle}
                  onChange={(e) => setHandle(e.target.value)}
                  placeholder="ana_dev"
                  className="w-full rounded-lg border border-white/10 bg-[#0b0e14] px-3 py-2 font-mono text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
                />
              </div>
            </>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">Correo electrónico</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="dev@ejemplo.com"
              className="w-full rounded-lg border border-white/10 bg-[#0b0e14] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">Contraseña</label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Mínimo 6 caracteres"
              className="w-full rounded-lg border border-white/10 bg-[#0b0e14] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
            />
          </div>

          {error && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-sky-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-sky-400 disabled:opacity-50"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            {mode === 'register' ? 'Guardar cuenta en la nube' : 'Entrar al Studio'}
          </button>
        </form>
      </div>
    </div>
  );
}
