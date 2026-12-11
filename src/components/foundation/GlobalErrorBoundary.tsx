import { Component, type ErrorInfo, type ReactNode } from "react";
import { diagnostics } from "@/lib/services/clientDiagnosticsService";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error?: Error | null;
}

export class GlobalErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("[GlobalErrorBoundary] Recovered render error:", error, errorInfo?.componentStack);
    try {
      diagnostics.recordLog({
        level: "WARN",
        category: "RENDER",
        message: error?.message || "Render issue recovered",
        stack: error?.stack,
        context: {
          componentStack: errorInfo?.componentStack,
        },
      });
    } catch {
      // silent
    }
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4 text-center font-sans">
          <div className="max-w-md w-full bg-white rounded-3xl p-8 border border-slate-200 shadow-xl space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-sky-50 text-[#0f3460] flex items-center justify-center mx-auto text-xl font-bold">
              MW
            </div>
            <h1 className="text-xl font-black text-slate-900">MarineWorld System Recovery</h1>
            <p className="text-xs text-slate-600 leading-relaxed">
              A temporary rendering issue occurred while displaying this page. Your data is safe and protected.
            </p>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  this.setState({ hasError: false, error: null });
                  window.location.reload();
                }}
                className="flex-1 py-2.5 rounded-xl bg-[#0a2540] hover:bg-[#071c33] text-white text-xs font-bold transition shadow-sm cursor-pointer"
              >
                Refresh Page
              </button>
              <button
                type="button"
                onClick={() => (window.location.href = "/")}
                className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition cursor-pointer"
              >
                Home Page
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
