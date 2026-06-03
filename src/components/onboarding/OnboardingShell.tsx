import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";

interface OnboardingShellProps {
  step: number;
  totalSteps: number;
  stepName: string;
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
}

/**
 * Monako cinematic onboarding shell.
 * Same DNA as AuthShell — black canvas, diffuse orange orbs, glassmorphism —
 * but wider (max-w-[640px]) and with a premium progress rail at the top.
 */
export function OnboardingShell({
  step,
  totalSteps,
  stepName,
  title,
  subtitle,
  children,
  footer,
}: OnboardingShellProps) {
  const pct = Math.round((step / totalSteps) * 100);

  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-[#0a0807] text-white antialiased">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(60% 50% at 15% 10%, rgba(255,109,41,0.20) 0%, rgba(255,109,41,0) 60%), radial-gradient(50% 45% at 90% 95%, rgba(69,48,39,0.55) 0%, rgba(10,8,7,0) 70%), radial-gradient(40% 35% at 55% 50%, rgba(255,109,41,0.05) 0%, rgba(10,8,7,0) 70%)",
        }}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-[0.04]"
        style={{
          backgroundImage:
            "repeating-linear-gradient(0deg, rgba(255,255,255,0.6) 0 1px, transparent 1px 3px)",
        }}
      />

      <header className="relative z-10 flex items-center justify-between px-8 py-7 md:px-12">
        <Link to="/" className="flex items-center gap-2">
          <div className="size-7 rounded-full bg-gradient-to-br from-[#FF6D29] to-[#a8431a] shadow-[0_0_20px_rgba(255,109,41,0.35)]" />
          <span className="text-lg tracking-[0.18em] font-light">MONAKO</span>
        </Link>
        <div className="text-[11px] uppercase tracking-[0.22em] text-white/40">
          Configuração inicial · {step}/{totalSteps}
        </div>
      </header>

      <main className="relative z-10 flex items-start justify-center px-6 pb-24 pt-2 md:pt-8">
        <div className="w-full max-w-[640px]">
          {/* Progress rail */}
          <div className="mb-8">
            <div className="flex items-center justify-between text-[10px] uppercase tracking-[0.32em] text-white/40 mb-3">
              <span className="text-[#FF6D29]/90">{stepName}</span>
              <span>{pct}%</span>
            </div>
            <div className="h-[2px] w-full rounded-full bg-white/[0.06] overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-700 ease-out"
                style={{
                  width: `${pct}%`,
                  background:
                    "linear-gradient(90deg, #FF7A3D 0%, #FF6D29 50%, #d65520 100%)",
                  boxShadow: "0 0 18px rgba(255,109,41,0.6)",
                }}
              />
            </div>
          </div>

          <div
            className="relative rounded-[28px] border border-white/[0.06] p-9 md:p-12"
            style={{
              background:
                "linear-gradient(180deg, rgba(255,255,255,0.035) 0%, rgba(255,255,255,0.015) 100%)",
              backdropFilter: "blur(24px) saturate(120%)",
              WebkitBackdropFilter: "blur(24px) saturate(120%)",
              boxShadow:
                "0 30px 80px -20px rgba(0,0,0,0.6), inset 0 1px 0 rgba(255,255,255,0.06)",
            }}
          >
            <h1
              className="text-[34px] md:text-[42px] leading-[1.05] font-light tracking-[-0.02em]"
              style={{
                fontFamily:
                  "'Instrument Serif', 'Cormorant Garamond', Georgia, serif",
              }}
            >
              {title}
            </h1>
            {subtitle ? (
              <p className="mt-3 text-[15px] text-white/55 leading-relaxed max-w-[520px]">
                {subtitle}
              </p>
            ) : null}

            <div className="mt-10">{children}</div>

            {footer ? (
              <div className="mt-10 pt-6 border-t border-white/[0.06]">
                {footer}
              </div>
            ) : null}
          </div>

          <p className="mt-6 text-center text-[11px] uppercase tracking-[0.28em] text-white/30">
            Você pode editar tudo isso depois
          </p>
        </div>
      </main>
    </div>
  );
}
