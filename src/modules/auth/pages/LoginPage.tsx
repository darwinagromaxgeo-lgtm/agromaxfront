import React, { useState } from 'react';
import { useAuth } from '../../../app/providers/AuthProvider';
import { Navigate, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Eye, EyeOff } from 'lucide-react';
import { BrandLogo } from '../../../shared/components/BrandLogo';
import { AppLoading } from '../../../shared/components/AppLoading';
import { effectiveHome } from '../../../shared/utils/accessPolicy';

export function LoginPage() {
  const { login, user: currentUser, selectedBranch, isLoading: restoringSession, token } = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const user = await login(username.trim(), password);
      navigate(effectiveHome(user, localStorage.getItem('selectedBranchId') || undefined), { replace: true });
      toast.success('Bienvenido');
    } catch (err: any) {
      const status = err.response?.status;
      const msg = err.response?.data?.message;
      const serverMessage = Array.isArray(msg) ? msg[0] : msg;
      // 400 = validation of the form fields (English class-validator text): never show it raw.
      const errorMsg = status === 401 ? (typeof serverMessage === 'string' && serverMessage ? serverMessage : 'Usuario o contraseña inválidos')
        : status === 400 ? 'Usuario o contraseña inválidos'
        : err.response ? 'No se pudo iniciar sesión. Intenta nuevamente.' : 'No se pudo conectar al servidor. Revisa tu conexión e intenta nuevamente.';
      toast.error(errorMsg, { duration: 5000 });
    } finally {
      setLoading(false);
    }
  };

  // Already signed in (e.g. opened /login from a bookmark). During a submit the handler navigates itself.
  if (!loading && token && restoringSession && !currentUser) return <div className="min-h-screen grid place-items-center bg-[#f7f7ef]"><AppLoading /></div>;
  if (currentUser && !loading) return <Navigate to={effectiveHome(currentUser, selectedBranch?.id)} replace />;

  return (
    <div className="min-h-screen flex bg-gradient-to-br from-primary-50 via-white to-primary-100">
      {/* Left panel - branding */}
      <div className="hidden lg:flex lg:w-1/2 relative bg-gradient-to-br from-primary-600 to-primary-700 text-white p-12 flex-col justify-between overflow-hidden">
        <div className="absolute -top-24 -right-24 w-96 h-96 bg-white/10 rounded-full" />
        <div className="absolute -bottom-32 -left-16 w-80 h-80 bg-white/5 rounded-full" />

        <div className="relative w-full max-w-md rounded-2xl bg-white px-6 py-5 shadow-lg">
          <BrandLogo variant="horizontal" className="h-auto w-full" />
          <div className="mt-3 h-1 w-14 rounded-full bg-accent-600" />
        </div>

        <div className="relative">
          <h2 className="text-4xl font-bold leading-tight mb-4">
            Gestiona tu negocio<br />agrícola con confianza
          </h2>
          <p className="text-white text-base max-w-md">
            Control de ventas, inventario y cartera en una sola plataforma diseñada para distribuidoras de agroquímicos.
          </p>
        </div>

        <div className="relative text-sm text-white">
          © {new Date().getFullYear()} Agromax. Todos los derechos reservados.
        </div>
      </div>

      {/* Right panel - form */}
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-md">
          <div className="lg:hidden mb-10 mx-auto w-full max-w-sm">
            <BrandLogo variant="horizontal" className="h-auto w-full" />
          </div>

          <div className="mb-8">
            <h1 className="text-3xl font-bold text-gray-900">Iniciar sesión</h1>
            <p className="text-sm text-gray-500 mt-1">Ingresa tus credenciales para continuar</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label htmlFor="login-username" className="block text-sm font-medium text-gray-700 mb-1.5">Usuario</label>
              <input
                id="login-username"
                name="username"
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Ingresa tu usuario"
                className="w-full px-4 py-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none transition-shadow"
                required
              />
            </div>
            <div>
              <label htmlFor="login-password" className="block text-sm font-medium text-gray-700 mb-1.5">Contraseña</label>
              <div className="relative">
                <input
                  id="login-password"
                  name="password"
                  autoComplete="current-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-4 py-2.5 pr-11 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none transition-shadow"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-gray-400 hover:text-gray-600"
                  aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  aria-pressed={showPassword}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 bg-primary-600 text-white rounded-xl hover:bg-primary-700 disabled:opacity-50 font-semibold transition-colors shadow-sm"
            >
              {loading ? 'Ingresando…' : 'Ingresar'}
            </button>
          </form>
          <p className="mt-6 text-center text-xs leading-5 text-gray-500">El ingreso de vendedores está habilitado de 6:00 a. m. a 9:00 p. m. (hora de Perú).</p>
        </div>
      </div>
    </div>
  );
}
