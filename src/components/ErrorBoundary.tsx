import React from 'react';
import { RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'Ocurrió un error inesperado.',
    };
  }

  componentDidCatch(error: Error): void {
    console.error('ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F6F7F5] flex items-center justify-center p-6">
          <div className="w-full max-w-md bg-white border border-[#E2E5E1] rounded-2xl p-6 text-center">
            <h1 className="font-display text-xl font-semibold text-[#14171A] mb-2">
              Algo salió mal en El Punto
            </h1>
            <p className="text-sm text-[#525B65] mb-5 leading-relaxed">
              No pudimos completar la operación. Reintenta recargar la pantalla; tus ventas guardadas en la nube siguen seguras.
            </p>
            <button
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-[#0F5C45] text-white text-sm font-medium hover:bg-[#0B4635] transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              Recargar aplicación
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
