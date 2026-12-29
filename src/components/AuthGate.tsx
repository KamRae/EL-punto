import { useState } from 'react';
import { LogIn, FileSpreadsheet, Smartphone, ShieldCheck } from 'lucide-react';
import { signInWithPopup } from 'firebase/auth';
import { auth, googleProvider } from '../firebase';

export function AuthGate() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSignIn = async () => {
    setError(null);
    setLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      console.error(err);
      setError('No se pudo iniciar sesión. Intenta nuevamente.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F7F5] flex flex-col justify-between p-5 sm:p-8">
      <header className="max-w-5xl w-full mx-auto flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#0F5C45]"
            aria-hidden="true"
          >
            <span className="h-2.5 w-2.5 rounded-full bg-white" />
          </span>
          <span className="font-display text-xl font-semibold tracking-tight text-[#14171A] whitespace-nowrap">
            El Punto
          </span>
        </div>
      </header>

      <main className="max-w-5xl w-full mx-auto my-auto py-10 grid grid-cols-1 lg:grid-cols-[1.15fr_0.85fr] gap-10 lg:gap-14 items-center">
        <div>
          <h1 className="font-display text-4xl sm:text-5xl font-semibold tracking-tight text-[#14171A] leading-[1.08] [text-wrap:balance]">
            Punto de venta diario para tu restaurante
          </h1>
          <p className="mt-4 text-base text-[#525B65] max-w-xl leading-relaxed">
            Registra cada orden desde tu celular, calcula al instante el total y el cambio a devolver, y descarga tu corte del día en Excel o PDF.
          </p>

          <div className="mt-8 grid grid-cols-1 sm:grid-cols-3 gap-5 pt-6 border-t border-[#E2E5E1]">
            <div>
              <Smartphone className="w-5 h-5 text-[#0F5C45] mb-2" />
              <p className="text-sm font-semibold text-[#14171A]">Hecho para celular</p>
              <p className="text-xs text-[#525B65] mt-1 leading-relaxed">
                Botones amplios para cobrar rápido con una sola mano.
              </p>
            </div>
            <div>
              <FileSpreadsheet className="w-5 h-5 text-[#0F5C45] mb-2" />
              <p className="text-sm font-semibold text-[#14171A]">Excel y PDF</p>
              <p className="text-xs text-[#525B65] mt-1 leading-relaxed">
                Descarga el resumen, órdenes y productos al cierre.
              </p>
            </div>
            <div>
              <ShieldCheck className="w-5 h-5 text-[#0F5C45] mb-2" />
              <p className="text-sm font-semibold text-[#14171A]">Guardado en la nube</p>
              <p className="text-xs text-[#525B65] mt-1 leading-relaxed">
                Tus ventas y tu menú se sincronizan con tu cuenta.
              </p>
            </div>
          </div>
        </div>

        <div className="bg-white border border-[#E2E5E1] rounded-2xl p-6 sm:p-8">
          <h2 className="font-display text-xl font-semibold text-[#14171A]">
            Entrar a El Punto
          </h2>
          <p className="text-sm text-[#525B65] mt-1.5 leading-relaxed">
            Inicia sesión con Google para abrir tu caja, administrar tu menú y conservar el historial de ventas de forma privada.
          </p>

          {error && (
            <div className="mt-4 rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-sm text-red-800">
              {error}
            </div>
          )}

          <button
            type="button"
            onClick={handleSignIn}
            disabled={loading}
            className="mt-6 w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#0F5C45] hover:bg-[#0B4635] disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
          >
            <LogIn className="w-4 h-4" />
            {loading ? 'Abriendo sesión...' : 'Continuar con Google'}
          </button>

          <p className="mt-4 text-xs text-[#737C87] leading-relaxed">
            Solo tú puedes ver y editar los registros de tu negocio.
          </p>
        </div>
      </main>

      <footer className="max-w-5xl w-full mx-auto text-xs text-[#737C87]">
        El Punto · Registro de ventas diarias
      </footer>
    </div>
  );
}
