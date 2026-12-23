import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  KeyRound,
  Loader2,
  Mail,
  RotateCw,
  ShieldCheck,
} from "lucide-react";
import type { LoginFormValues, MfaChallengeInfo } from "../../types/auth";
import {
  fetchLoginSecurityConfig,
  resendMfaOtpCode,
  signIn,
  verifyMfaCode,
} from "../../lib/auth";
import { ApiError } from "../../lib/api";
import LoginForm from "../../components/ui/LoginForm";
import LoginHero from "../../components/ui/LoginHero";
import SalesCrmLogo from "../../components/ui/SalesCrmLogo";
import "./login-responsive.css";

export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();

  const [error, setError] = useState("");
  const [infoMessage, setInfoMessage] = useState("");
  const [pending, setPending] = useState(false);

  const [captchaEnabled, setCaptchaEnabled] = useState(false);
  const [turnstileSiteKey, setTurnstileSiteKey] = useState<string | null>(null);
  const [turnstileResetSignal, setTurnstileResetSignal] = useState(0);

  const [mfaChallenge, setMfaChallenge] = useState<MfaChallengeInfo | null>(null);
  const [mfaRemember, setMfaRemember] = useState(true);
  const [mfaCode, setMfaCode] = useState("");
  const [mfaResending, setMfaResending] = useState(false);

  const from = (location.state as { from?: string } | null)?.from ?? "/";

  useEffect(() => {
    let cancelled = false;
    void fetchLoginSecurityConfig()
      .then((cfg) => {
        if (cancelled) return;
        setCaptchaEnabled(Boolean(cfg?.captchaEnabled));
        setTurnstileSiteKey(cfg?.turnstileSiteKey ?? null);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleLoginSubmit(values: LoginFormValues) {
    setPending(true);
    setError("");
    setInfoMessage("");
    const result = await signIn(values);
    setPending(false);

    if (result.ok) {
      if (result.mfaRequired) {
        setMfaChallenge(result.mfa);
        setMfaRemember(values.remember);
        setMfaCode("");
        return;
      }
      navigate(from, { replace: true });
      return;
    }

    setError(result.error);
    if (captchaEnabled) {
      setTurnstileResetSignal((prev) => prev + 1);
    }
  }

  async function handleVerifyMfaSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!mfaChallenge) return;

    const cleaned = mfaCode.replace(/\s+/g, "");
    if (cleaned.length < 6) {
      setError("Please enter the 6-digit verification code.");
      return;
    }

    setPending(true);
    setError("");
    setInfoMessage("");
    const result = await verifyMfaCode({
      mfaToken: mfaChallenge.mfaToken,
      code: cleaned,
      remember: mfaRemember,
    });
    setPending(false);

    if (result.ok) {
      navigate(from, { replace: true });
      return;
    }
    setError(result.error);
  }

  async function handleResendOtp() {
    if (!mfaChallenge) return;
    setMfaResending(true);
    setError("");
    setInfoMessage("");
    try {
      const updated = await resendMfaOtpCode(mfaChallenge.mfaToken);
      setMfaChallenge(updated);
      setMfaCode("");
      setInfoMessage(`A new verification code was sent to ${updated.maskedEmail}.`);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Unable to send verification code. Please try again.",
      );
    } finally {
      setMfaResending(false);
    }
  }

  function handleBackToLogin() {
    setMfaChallenge(null);
    setMfaCode("");
    setError("");
    setInfoMessage("");
    if (captchaEnabled) {
      setTurnstileResetSignal((prev) => prev + 1);
    }
  }

  return (
    <div className="flex min-h-screen h-[100dvh] w-full overflow-hidden selection:bg-[#2563eb] selection:text-white">
      {/* LEFT: hero panel */}
      <div className="hidden lg:block lg:w-[55%] xl:w-[58%] shrink-0 h-full">
        <LoginHero />
      </div>
      {/* RIGHT: white form panel */}
      <div className="login-form-panel flex flex-1 items-center justify-center bg-white h-full px-8 py-10 sm:px-14 lg:px-16 overflow-y-auto">
        <div className="w-full max-w-[420px] my-auto animate-in fade-in zoom-in-95 duration-200">
          <div className="login-mobile-logo lg:hidden mb-8">
            <SalesCrmLogo size="lg" height="clamp(28px, min(5vh,3.8vw), 42px)" />
          </div>

          {!mfaChallenge ? (
            <LoginForm
              onSubmit={handleLoginSubmit}
              error={error}
              pending={pending}
              captchaEnabled={captchaEnabled}
              turnstileSiteKey={turnstileSiteKey}
              turnstileResetSignal={turnstileResetSignal}
            />
          ) : (
            <div className="login-form w-full flex flex-col">
              <button
                type="button"
                onClick={handleBackToLogin}
                className="mb-5 inline-flex items-center gap-1.5 self-start text-xs font-semibold text-slate-500 hover:text-slate-800 transition cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to sign in
              </button>

              <div className="mb-6">
                <div className="mb-3 inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-50 text-blue-600 border border-blue-100">
                  <Mail className="h-5 w-5" />
                </div>
                <h2 className="text-[28px] font-bold tracking-tight text-slate-900 leading-tight">
                  Email Verification
                </h2>
                <p className="mt-1.5 text-[14px] text-slate-500">
                  Enter the 6-digit verification code sent to{" "}
                  <span className="font-semibold text-slate-700">
                    {mfaChallenge.maskedEmail}
                  </span>
                </p>
              </div>

              {error && (
                <div
                  role="alert"
                  className="mb-4 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-[13px] text-rose-700"
                >
                  <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-rose-200 text-[10px] font-bold text-rose-700">
                    !
                  </span>
                  <span>{error}</span>
                </div>
              )}

              {infoMessage && (
                <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[13px] text-emerald-700">
                  <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{infoMessage}</span>
                </div>
              )}

              <form onSubmit={handleVerifyMfaSubmit} className="flex flex-col gap-4">
                <div>
                  <label
                    htmlFor="mfa-code"
                    className="block text-[14px] font-semibold text-slate-800 mb-2"
                  >
                    Email OTP Code
                  </label>
                  <div className="relative flex items-center h-[54px] rounded-xl border border-slate-200 bg-white hover:border-slate-300 focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-100 transition-all">
                    <span className="pl-4 text-slate-400 shrink-0 pointer-events-none">
                      <KeyRound className="h-[18px] w-[18px]" strokeWidth={1.7} />
                    </span>
                    <input
                      id="mfa-code"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      value={mfaCode}
                      onChange={(e) =>
                        setMfaCode(e.target.value.replace(/[^0-9]/g, "").slice(0, 6))
                      }
                      placeholder="Enter 6-digit code"
                      className="w-full bg-transparent h-full pl-3 pr-4 text-[18px] font-mono tracking-[0.35em] text-slate-900 placeholder:font-sans placeholder:text-[14px] placeholder:tracking-normal placeholder:text-slate-400 outline-none"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={pending || mfaResending}
                  className="w-full h-[54px] rounded-xl bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-semibold text-[15px] flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer disabled:opacity-75 disabled:cursor-not-allowed"
                >
                  {pending ? (
                    <>
                      <Loader2 className="h-[18px] w-[18px] animate-spin" />
                      <span>Verifying...</span>
                    </>
                  ) : (
                    <>
                      <span>Verify &amp; Sign in</span>
                      <ArrowRight className="h-[18px] w-[18px]" strokeWidth={2.2} />
                    </>
                  )}
                </button>
              </form>

              <div className="mt-4 flex items-center justify-between text-xs text-slate-500">
                <span>Code expires in {mfaChallenge.expiresInMinutes} mins</span>
                <button
                  type="button"
                  disabled={mfaResending}
                  onClick={() => void handleResendOtp()}
                  className="inline-flex items-center gap-1 font-semibold text-blue-600 hover:text-blue-700 cursor-pointer disabled:opacity-50"
                >
                  <RotateCw
                    className={`h-3.5 w-3.5 ${mfaResending ? "animate-spin" : ""}`}
                  />
                  Resend code
                </button>
              </div>

              <div className="login-form-footer mt-8 text-center text-[12px] text-slate-400 font-normal">
                &copy; 2026 Vibrantick Infotech Solutions. All rights reserved.
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
