import { PageMetadata } from "@/components/foundation/PageMetadata";
import { Building2, Compass, Home, ArrowLeft, AlertTriangle } from "lucide-react";

export function NotFoundPage({
  requestedSlug,
  requestedPath,
  entityType = "company",
}: {
  requestedSlug?: string;
  requestedPath?: string;
  entityType?: "company" | "page";
}) {
  const currentPath =
    requestedPath ||
    (typeof window !== "undefined" ? window.location.pathname : "/404");

  const cleanSlug = requestedSlug
    ? decodeURIComponent(requestedSlug).replace(/\.+$/, "").trim()
    : undefined;

  const isCompanyNotFound = entityType === "company" && Boolean(cleanSlug);

  return (
    <div className="min-h-screen bg-canvas flex flex-col font-sans text-graphite">
      <PageMetadata
        title={
          isCompanyNotFound
            ? `404 — Company Not Found (${cleanSlug}) | MarineWorld.City`
            : "404 — Page Not Found | MarineWorld.City"
        }
        description="The requested company profile or registry page could not be found in the MarineWorld.City sovereign maritime registry."
      />

      {/* Top Institutional Navigation Bar */}
      <header className="bg-white border-b border-line px-6 py-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <a
            href="/"
            className="flex items-center gap-2.5 text-sm font-bold text-graphite hover:text-royal transition"
          >
            <div className="w-7 h-7 rounded-lg bg-slate-900 text-white flex items-center justify-center font-mono text-xs font-bold">
              MW
            </div>
            <span>MarineWorld.City</span>
          </a>

          <div className="flex items-center gap-4 text-xs font-semibold text-slate-600">
            <a href="/companies" className="hover:text-royal transition">
              Companies Registry
            </a>
            <a href="/cities" className="hover:text-royal transition">
              Sector Cities
            </a>
          </div>
        </div>
      </header>

      {/* Main 404 Content */}
      <main className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-lg w-full bg-white rounded-2xl border border-line p-8 sm:p-10 text-center space-y-6 shadow-sm">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-rose-50 border border-rose-200 text-rose-700 font-mono text-xs font-bold uppercase tracking-widest">
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>ERROR 404 • NOT FOUND</span>
          </div>

          <div className="w-16 h-16 rounded-2xl bg-slate-900 text-white flex items-center justify-center mx-auto shadow-xs">
            <Building2 className="w-8 h-8 text-cyan-400" />
          </div>

          <div className="space-y-2">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-graphite tracking-tight">
              {isCompanyNotFound ? "Company Profile Not Found" : "Page Not Found"}
            </h1>
            <p className="text-sm text-stone leading-relaxed">
              {isCompanyNotFound ? (
                <>
                  No verified company or institutional organization is registered with the identifier{" "}
                  <code className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono text-xs font-bold text-royal">
                    {cleanSlug}
                  </code>{" "}
                  in the MarineWorld.City registry.
                </>
              ) : (
                <>
                  The requested address{" "}
                  <code className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono text-xs font-bold text-royal">
                    {currentPath}
                  </code>{" "}
                  does not correspond to an active record on MarineWorld.City.
                </>
              )}
            </p>
          </div>

          <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
            <a
              href="/companies"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-royal text-white text-xs font-bold hover:bg-blue-700 transition shadow-xs"
            >
              <Compass className="w-4 h-4" />
              <span>Explore Companies Registry</span>
            </a>
            <a
              href="/"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl border border-slate-300 bg-white text-graphite text-xs font-bold hover:bg-slate-50 transition"
            >
              <Home className="w-4 h-4 text-slate-500" />
              <span>Return to Home</span>
            </a>
          </div>
        </div>
      </main>
    </div>
  );
}

