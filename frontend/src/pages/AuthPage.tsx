import { zodResolver } from '@hookform/resolvers/zod';
import { motion } from 'framer-motion';
import { Eye, EyeOff, Moon, Sun, Ticket } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useLocation, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { ApiError } from '../api/client';
import { Button } from '../components/ui/Button';
import { SegmentedControl } from '../components/ui/SegmentedControl';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';

type AuthMode = 'login' | 'register';

const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
});

type LoginFormValues = z.infer<typeof loginSchema>;
type RegisterFormValues = z.infer<typeof registerSchema>;

export function AuthPage() {
  const [mode, setMode] = useState<AuthMode>('login');
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const { login, register: registerAccount } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const fromPath = (location.state as { from?: string } | null)?.from ?? '/';

  const loginForm = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const registerForm = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: '', email: '', password: '' },
  });

  const handleModeChange = (next: AuthMode) => {
    setMode(next);
    setServerError(null);
  };

  const onLoginSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    try {
      const user = await login(values.email, values.password);
      showToast(`Welcome back, ${user.name}`, 'success');
      navigate(fromPath, { replace: true });
    } catch (err) {
      setServerError(err instanceof ApiError ? err.message : 'Unable to sign in');
    }
  };

  const onRegisterSubmit = async (values: RegisterFormValues) => {
    setServerError(null);
    try {
      const user = await registerAccount(values.name, values.email, values.password);
      showToast(`Account created — welcome, ${user.name}`, 'success');
      navigate('/', { replace: true });
    } catch (err) {
      setServerError(err instanceof ApiError ? err.message : 'Unable to create account');
    }
  };

  const fillDemo = (email: string, password: string) => {
    setMode('login');
    setServerError(null);
    loginForm.setValue('email', email, { shouldValidate: true });
    loginForm.setValue('password', password, { shouldValidate: true });
  };

  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-canvas px-4 py-12">
      <div
        className="pointer-events-none absolute -left-32 -top-32 h-96 w-96 rounded-full bg-accent/15 blur-3xl"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -bottom-32 -right-32 h-96 w-96 rounded-full bg-purple-500/15 blur-3xl"
        aria-hidden="true"
      />

      <button
        type="button"
        onClick={toggleTheme}
        aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
        className="absolute right-6 top-6 flex h-10 w-10 items-center justify-center rounded-full border border-border bg-surface text-ink-secondary shadow-sm transition hover:text-ink"
      >
        {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
      </button>

      <motion.section
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 360, damping: 32 }}
        className="glass-surface relative z-10 w-full max-w-md rounded-sheet border border-border p-8 shadow-sheet"
      >
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent text-white shadow-sm">
            <Ticket className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-2xl font-semibold tracking-tight text-ink">
            {mode === 'login' ? 'Sign in to EventPass' : 'Create your EventPass'}
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            {mode === 'login'
              ? 'Access upcoming shows and manage your tickets.'
              : 'Book concerts, conferences, sports, and theatre in seconds.'}
          </p>

          <div className="mt-5">
            <SegmentedControl
              ariaLabel="Authentication mode"
              layoutGroupId="auth-mode"
              value={mode}
              onChange={handleModeChange}
              options={[
                { value: 'login', label: 'Sign In' },
                { value: 'register', label: 'Create Account' },
              ]}
            />
          </div>
        </div>

        {serverError && (
          <div
            role="alert"
            className="mb-5 rounded-control border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger"
          >
            {serverError}
          </div>
        )}

        {mode === 'login' ? (
          <form onSubmit={loginForm.handleSubmit(onLoginSubmit)} noValidate className="space-y-4">
            <div>
              <label htmlFor="login-email" className="block text-xs font-medium text-ink-secondary">
                Email
              </label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                {...loginForm.register('email')}
                className="mt-1.5 w-full rounded-control border border-border bg-surface px-4 py-2.5 text-sm text-ink placeholder:text-ink-tertiary"
              />
              {loginForm.formState.errors.email && (
                <p className="mt-1 text-xs text-danger">
                  {loginForm.formState.errors.email.message}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-xs font-medium text-ink-secondary"
              >
                Password
              </label>
              <div className="relative mt-1.5">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  {...loginForm.register('password')}
                  className="w-full rounded-control border border-border bg-surface px-4 py-2.5 pr-11 text-sm text-ink placeholder:text-ink-tertiary"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-ink-tertiary hover:bg-surface-subtle hover:text-ink"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {loginForm.formState.errors.password && (
                <p className="mt-1 text-xs text-danger">
                  {loginForm.formState.errors.password.message}
                </p>
              )}
            </div>

            <Button
              type="submit"
              size="lg"
              disabled={loginForm.formState.isSubmitting}
              className="mt-2 w-full"
            >
              {loginForm.formState.isSubmitting ? 'Signing in...' : 'Sign In'}
            </Button>

            <div className="rounded-control border border-border bg-surface-subtle/60 p-3 text-center">
              <p className="text-[11px] font-medium uppercase tracking-wider text-ink-tertiary">
                Quick Demo Access
              </p>
              <div className="mt-2 flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => fillDemo('demo@eventpass.dev', 'Demo1234!')}
                  className="rounded-full border border-border bg-surface px-3 py-1 text-xs font-medium text-ink-secondary transition hover:text-ink"
                >
                  Fill Demo Guest
                </button>
                <button
                  type="button"
                  onClick={() => fillDemo('admin@eventpass.dev', 'AdminPassword123!')}
                  className="rounded-full border border-border bg-surface px-3 py-1 text-xs font-medium text-accent transition hover:bg-accent-soft"
                >
                  Fill Demo Admin
                </button>
              </div>
            </div>
          </form>
        ) : (
          <form
            onSubmit={registerForm.handleSubmit(onRegisterSubmit)}
            noValidate
            className="space-y-4"
          >
            <div>
              <label htmlFor="reg-name" className="block text-xs font-medium text-ink-secondary">
                Full Name
              </label>
              <input
                id="reg-name"
                type="text"
                autoComplete="name"
                placeholder="Alex Morgan"
                {...registerForm.register('name')}
                className="mt-1.5 w-full rounded-control border border-border bg-surface px-4 py-2.5 text-sm text-ink placeholder:text-ink-tertiary"
              />
              {registerForm.formState.errors.name && (
                <p className="mt-1 text-xs text-danger">
                  {registerForm.formState.errors.name.message}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="reg-email" className="block text-xs font-medium text-ink-secondary">
                Email
              </label>
              <input
                id="reg-email"
                type="email"
                autoComplete="email"
                placeholder="alex@example.com"
                {...registerForm.register('email')}
                className="mt-1.5 w-full rounded-control border border-border bg-surface px-4 py-2.5 text-sm text-ink placeholder:text-ink-tertiary"
              />
              {registerForm.formState.errors.email && (
                <p className="mt-1 text-xs text-danger">
                  {registerForm.formState.errors.email.message}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="reg-password"
                className="block text-xs font-medium text-ink-secondary"
              >
                Password
              </label>
              <div className="relative mt-1.5">
                <input
                  id="reg-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder="At least 8 characters"
                  {...registerForm.register('password')}
                  className="w-full rounded-control border border-border bg-surface px-4 py-2.5 pr-11 text-sm text-ink placeholder:text-ink-tertiary"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-ink-tertiary hover:bg-surface-subtle hover:text-ink"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {registerForm.formState.errors.password && (
                <p className="mt-1 text-xs text-danger">
                  {registerForm.formState.errors.password.message}
                </p>
              )}
            </div>

            <Button
              type="submit"
              size="lg"
              disabled={registerForm.formState.isSubmitting}
              className="mt-2 w-full"
            >
              {registerForm.formState.isSubmitting ? 'Creating account...' : 'Create Account'}
            </Button>
          </form>
        )}
      </motion.section>
    </main>
  );
}
