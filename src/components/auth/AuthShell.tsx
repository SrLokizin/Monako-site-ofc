import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

interface AuthShellProps {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
}

/**
 * Monako cinematic auth shell.
 * - Pure black canvas with diffuse orange/brown orbs
 * - Glassmorphism card (backdrop-blur, low-alpha surfaces)
 * - Editorial serif logotype, refined tracking
 */
export function AuthShell({ eyebrow, title, subtitle, children, footer }: AuthShellProps) {
  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-[#0a0807] text-white antialiased">
      {/* Cinematic background */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(60% 50% at 20% 15%, rgba(255,109,41,0.18) 0%, rgba(255,109,41,0) 60%), radial-gradient(50% 45% at 85% 90%, rgba(69,48,39,0.55) 0%, rgba(10,8,7,0) 70%), radial-gradient(40% 35% at 50% 50%, rgba(255,109,41,0.06) 0%, rgba(10,8,7,0) 70%)",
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

      {/* Top bar */}
      <header className="relative z-10 flex items-center justify-between px-8 py-7 md:px-12">
        <Link to="/" className="flex items-center gap-2 group">
          <div className="size-7 rounded-full bg-gradient-to-br from-[#FF6D29] to-[#a8431a] shadow-[0_0_20px_rgba(255,109,41,0.35)]" />
          <span className="text-lg tracking-[0.18em] font-light">MONAKO</span>
        </Link>
        <Link
          to="/"
          className="text-[11px] uppercase tracking-[0.22em] text-white/50 hover:text-white/90 transition"
        >
          ← Voltar ao site
        </Link>
      </header>

      {/* Card */}
      <main className="relative z-10 flex items-center justify-center px-6 pb-24 pt-6 md:pt-14">
        <div className="w-full max-w-[460px]">
          <div
            className="relative rounded-[28px] border border-white/[0.06] p-9 md:p-11"
            style={{
              background:
                "linear-gradient(180deg, rgba(255,255,255,0.035) 0%, rgba(255,255,255,0.015) 100%)",
              backdropFilter: "blur(24px) saturate(120%)",
              WebkitBackdropFilter: "blur(24px) saturate(120%)",
              boxShadow:
                "0 30px 80px -20px rgba(0,0,0,0.6), inset 0 1px 0 rgba(255,255,255,0.06)",
            }}
          >
            {eyebrow ? (
              <div className="mb-5 text-[10px] uppercase tracking-[0.32em] text-[#FF6D29]/80">
                {eyebrow}
              </div>
            ) : null}
            <h1
              className="text-[34px] md:text-[40px] leading-[1.05] font-light tracking-[-0.02em]"
              style={{ fontFamily: "'Instrument Serif', 'Cormorant Garamond', Georgia, serif" }}
            >
              {title}
            </h1>
            {subtitle ? (
              <p className="mt-3 text-sm text-white/55 leading-relaxed max-w-[360px]">{subtitle}</p>
            ) : null}

            <div className="mt-8">{children}</div>

            {footer ? (
              <div className="mt-8 pt-6 border-t border-white/[0.06] text-[13px] text-white/55">
                {footer}
              </div>
            ) : null}
          </div>

          <p className="mt-6 text-center text-[11px] uppercase tracking-[0.28em] text-white/30">
            Luxury beauty operating system
          </p>
        </div>
      </main>
    </div>
  );
}

interface AuthFieldProps {
  label: string;
  type?: string;
  name: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  autoComplete?: string;
  required?: boolean;
  disabled?: boolean;
}

export function AuthField({
  label,
  type = "text",
  name,
  value,
  onChange,
  placeholder,
  autoComplete,
  required,
  disabled,
}: AuthFieldProps) {
  return (
    <label className="block">
      <span className="block text-[11px] uppercase tracking-[0.22em] text-white/45 mb-2">
        {label}
      </span>
      <input
        type={type}
        name={name}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoComplete={autoComplete}
        required={required}
        disabled={disabled}
        className="w-full h-12 rounded-xl bg-white/[0.025] border border-white/[0.08] px-4 text-[15px] text-white placeholder:text-white/25 outline-none transition focus:border-[#FF6D29]/60 focus:bg-white/[0.04] focus:shadow-[0_0_0_4px_rgba(255,109,41,0.08)] disabled:opacity-50"
      />
    </label>
  );
}

interface AuthButtonProps {
  children: ReactNode;
  type?: "button" | "submit";
  loading?: boolean;
  variant?: "primary" | "ghost";
  onClick?: () => void;
  disabled?: boolean;
}

export function AuthButton({
  children,
  type = "button",
  loading,
  variant = "primary",
  onClick,
  disabled,
}: AuthButtonProps) {
  if (variant === "primary") {
    return (
      <button
        type={type}
        onClick={onClick}
        disabled={disabled || loading}
        className="relative w-full h-12 rounded-xl text-[14px] font-medium tracking-wide text-white overflow-hidden transition disabled:opacity-60 disabled:cursor-not-allowed"
        style={{
          background: "linear-gradient(180deg, #FF7A3D 0%, #FF6D29 50%, #d65520 100%)",
          boxShadow:
            "0 10px 30px -10px rgba(255,109,41,0.55), inset 0 1px 0 rgba(255,255,255,0.25)",
        }}
      >
        <span className="relative z-10">{loading ? "Aguarde..." : children}</span>
      </button>
    );
  }
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled || loading}
      className="w-full h-12 rounded-xl border border-white/10 bg-white/[0.02] text-[14px] text-white/80 hover:bg-white/[0.05] transition"
    >
      {loading ? "Aguarde..." : children}
    </button>
  );
}

export function AuthError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div className="rounded-lg border border-red-500/20 bg-red-500/[0.06] px-4 py-3 text-[13px] text-red-300">
      {message}
    </div>
  );
}

export function AuthSuccess({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/[0.06] px-4 py-3 text-[13px] text-emerald-300">
      {message}
    </div>
  );
}
