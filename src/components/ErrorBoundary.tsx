import React from 'react';
import { RefreshCw } from 'lucide-react';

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

  componentDidCatch(error: Error) {
    console.error('App ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      const isPerm = this.state.message.includes('permission') || this.state.message.includes('PERMISSION_DENIED');
      return (
        <div className="min-h-screen bg-[#F5F5F7] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white rounded-3xl border border-black/[0.06] p-8 text-center shadow-sm">
            <h2 className="text-xl font-bold text-[#1D1D1F] mb-2">Algo salió mal</h2>
            <p className="text-sm text-[#6E6E73] mb-6 leading-relaxed">
              {isPerm
                ? 'Tu sesión necesita actualizar permisos de acceso. Recarga la página o vuelve a iniciar sesión.'
                : 'Tuvimos un inconveniente temporal al cargar tus datos.'}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#0071E3] text-white text-sm font-semibold hover:bg-[#0077ED] transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              Recargar aplicación
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
