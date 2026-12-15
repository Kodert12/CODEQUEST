import { useEffect, useState } from 'react';
import { Award, ArrowLeft, CheckCircle2, Code2, Printer, Copy, Check } from 'lucide-react';
import { api, type PublicCertificate } from '../lib/api';

interface CertificateViewProps {
  publicCode: string;
  onBack: () => void;
}

export function CertificateView({ publicCode, onBack }: CertificateViewProps) {
  const [fetchState, setFetchState] = useState<{
    publicCode: string;
    cert: PublicCertificate | null;
    error: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api
      .getPublicCertificate(publicCode)
      .then((res) => {
        if (!cancelled) {
          setFetchState({ publicCode, cert: res.certificate, error: '' });
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setFetchState({
            publicCode,
            cert: null,
            error: err instanceof Error ? err.message : 'No encontrado',
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [publicCode]);

  const loading = fetchState?.publicCode !== publicCode;
  const cert = !loading ? fetchState.cert : null;
  const error = !loading ? fetchState.error : '';

  function copyLink() {
    navigator.clipboard.writeText(window.location.href).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16 text-center text-sm text-slate-400">
        Verificando certificado en la base de datos...
      </div>
    );
  }

  if (error || !cert) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <p className="text-base text-rose-300">{error || 'Certificado no encontrado.'}</p>
        <button
          type="button"
          onClick={onBack}
          className="mt-4 inline-flex items-center gap-2 rounded-lg border border-white/10 bg-[#111620] px-4 py-2 text-sm text-slate-200"
        >
          <ArrowLeft className="h-4 w-4" />
          Volver a proyectos
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-[#111620] px-3.5 py-2 text-xs font-medium text-slate-300 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Volver al Studio
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={copyLink}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#111620] px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-sky-400"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Enlace copiado' : 'Copiar URL verificable'}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-white"
          >
            <Printer className="h-3.5 w-3.5" />
            Imprimir / PDF
          </button>
        </div>
      </div>

      {/* Verifiable Credential Card */}
      <section className="rounded-2xl border border-emerald-500/25 bg-[#111620] p-8 sm:p-10">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-6">
          <div className="flex items-center gap-2.5 text-emerald-400">
            <Award className="h-6 w-6" />
            <span className="text-xs font-semibold uppercase tracking-widest">
              Certificado Técnico Verificado · CodeQuest Studio
            </span>
          </div>
          <span className="rounded-md bg-emerald-500/10 px-3 py-1 font-mono text-xs font-semibold text-emerald-300">
            ID: {cert.publicCode}
          </span>
        </div>

        <div className="mt-8">
          <p className="text-xs uppercase tracking-wider text-slate-400">Otorgado a</p>
          <h1 className="mt-1 text-3xl font-bold text-slate-100">{cert.author.name}</h1>
          <p className="font-mono text-sm text-sky-400">@{cert.author.handle}</p>

          <p className="mt-6 text-sm text-slate-400">
            Por diseñar, implementar y aprobar todas las pruebas unitarias y revisión técnica de:
          </p>
          <h2 className="mt-1 text-2xl font-semibold text-slate-100">{cert.title}</h2>
          <p className="mt-1 text-sm text-slate-400">{cert.project.subtitle}</p>

          <div className="mt-6 flex flex-wrap gap-2">
            {cert.project.skillTags.map((tag) => (
              <span
                key={tag}
                className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-[#0b0e14] px-2.5 py-1 text-xs font-medium text-slate-300"
              >
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                {tag}
              </span>
            ))}
          </div>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-4 border-t border-white/10 pt-6 sm:grid-cols-3">
          <div>
            <div className="text-xs text-slate-500">Ruta técnica</div>
            <div className="mt-1 font-mono text-sm font-semibold text-slate-200">{cert.track}</div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Calificación promedio IA</div>
            <div className="mt-1 font-mono text-sm font-semibold text-emerald-400">
              {cert.aiAverageScore} / 100
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Fecha de emisión</div>
            <div className="mt-1 font-mono text-sm text-slate-200">
              {new Date(cert.issuedAt).toLocaleDateString('es-PE', {
                year: 'numeric',
                month: 'long',
                day: 'numeric',
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Auditable Code Snapshot */}
      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <Code2 className="h-5 w-5 text-sky-400" />
          <h3 className="text-base font-semibold text-slate-100">
            Snapshot del Código Aprobado (Evidencia Verificable)
          </h3>
        </div>

        <div className="space-y-4">
          {cert.completedFilesSnapshot.map((stage) => (
            <div
              key={stage.stageIndex}
              className="rounded-xl border border-white/10 bg-[#111620] p-5"
            >
              <div className="text-xs font-semibold uppercase tracking-wider text-sky-400">
                Etapa {stage.stageIndex} · {stage.stageTitle}
              </div>
              <div className="mt-3 space-y-3">
                {stage.files
                  .filter((f) => !f.readOnly)
                  .map((f) => (
                    <div key={f.path} className="overflow-hidden rounded-lg border border-white/10 bg-[#0b0e14]">
                      <div className="border-b border-white/10 bg-[#151b26] px-3 py-1.5 font-mono text-xs text-slate-300">
                        {f.path}
                      </div>
                      <pre className="overflow-x-auto p-3 font-mono text-xs leading-relaxed text-slate-200">
                        {f.content}
                      </pre>
                    </div>
                  ))}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
