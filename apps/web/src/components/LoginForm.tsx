'use client';

import { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { loginSchema, type LoginInput } from '@plataforma/shared';
import { motion } from 'framer-motion';
import { Mail, Lock, Eye, EyeOff, AlertCircle, Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface LoginFormProps {
  onSuccess?: () => void;
  redirectTo?: string;
  isModal?: boolean;
}

export function LoginForm({ onSuccess, redirectTo, isModal = false }: LoginFormProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { login } = useAuth();

  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const redirectTarget =
    redirectTo || searchParams.get('redirectTo') || '/dashboard';

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  const onSubmit = async (data: LoginInput) => {
    setServerError(null);
    try {
      const result = await login(data.email, data.password);
      if (result.success) {
        if (onSuccess) {
          onSuccess();
        }
        router.push(redirectTarget);
        router.refresh();
      } else {
        setServerError(result.error || 'Credenciales incorrectas');
      }
    } catch (err) {
      console.error('Error logging in:', err);
      setServerError('Ocurrió un error inesperado. Inténtalo de nuevo.');
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
      {serverError && (
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-center gap-2.5 p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{serverError}</span>
        </motion.div>
      )}

      {/* Email Field */}
      <div className="space-y-1.5">
        <label className="block text-xs font-semibold uppercase tracking-wider text-mist">
          Correo Electrónico
        </label>
        <div className="relative">
          <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-mist/70 pointer-events-none" />
          <input
            type="email"
            placeholder="tu@correo.com"
            autoComplete="email"
            disabled={isSubmitting}
            {...register('email')}
            className={`w-full pl-10 pr-4 py-3 rounded-xl bg-abyss border text-luminous placeholder-mist/40 text-sm focus:outline-none focus:ring-1 transition-all ${
              errors.email
                ? 'border-red-500/60 focus:border-red-500 focus:ring-red-500'
                : 'border-slateVeil focus:border-electricCyan focus:ring-electricCyan'
            }`}
          />
        </div>
        {errors.email && (
          <p className="text-xs text-red-400 mt-1">{errors.email.message}</p>
        )}
      </div>

      {/* Password Field */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <label className="block text-xs font-semibold uppercase tracking-wider text-mist">
            Contraseña
          </label>
        </div>
        <div className="relative">
          <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-mist/70 pointer-events-none" />
          <input
            type={showPassword ? 'text' : 'password'}
            placeholder="••••••••"
            autoComplete="current-password"
            disabled={isSubmitting}
            {...register('password')}
            className={`w-full pl-10 pr-11 py-3 rounded-xl bg-abyss border text-luminous placeholder-mist/40 text-sm focus:outline-none focus:ring-1 transition-all ${
              errors.password
                ? 'border-red-500/60 focus:border-red-500 focus:ring-red-500'
                : 'border-slateVeil focus:border-electricCyan focus:ring-electricCyan'
            }`}
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            className="absolute right-3.5 top-1/2 -translate-y-1/2 text-mist hover:text-luminous transition-colors"
            aria-label={showPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
          >
            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>
        {errors.password && (
          <p className="text-xs text-red-400 mt-1">{errors.password.message}</p>
        )}
      </div>

      {/* Submit Button */}
      <motion.button
        type="submit"
        disabled={isSubmitting}
        whileTap={{ scale: 0.98 }}
        className="w-full py-3.5 px-4 rounded-xl bg-electricCyan text-deepInk font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-electricCyan/20 hover:shadow-electricCyan/35 transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed mt-2 cursor-pointer"
      >
        {isSubmitting ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Iniciando sesión...</span>
          </>
        ) : (
          <span>Iniciar sesión</span>
        )}
      </motion.button>

      {/* Footer link to register */}
      <div className="text-center pt-2">
        <p className="text-xs sm:text-sm text-mist">
          ¿Aún no tienes una cuenta?{' '}
          <Link
            href={`/registro${redirectTarget ? `?redirectTo=${encodeURIComponent(redirectTarget)}` : ''}`}
            className="text-electricCyan font-semibold hover:underline"
          >
            Regístrate aquí
          </Link>
        </p>
      </div>
    </form>
  );
}

