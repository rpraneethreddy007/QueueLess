import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { resendUserVerification, verifyUserEmail } from "../lib/api.js";

export default function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token") || "";

  const [status, setStatus] = useState("idle");
  const [error, setError] = useState("");
  const [email, setEmail] = useState("");
  const [resendMessage, setResendMessage] = useState("");
  const [resending, setResending] = useState(false);

  async function handleVerify() {
    setError("");
    setStatus("verifying");

    try {
      await verifyUserEmail(token);
      setStatus("success");
    } catch (err) {
      setStatus("failed");
      setError(
        err.message || "This verification link is invalid or has expired.",
      );
    }
  }

  async function handleResend(event) {
    event.preventDefault();
    setError("");
    setResendMessage("");

    if (!email.trim()) {
      setError("Enter the email address used during registration.");
      return;
    }

    setResending(true);

    try {
      await resendUserVerification(email.trim().toLowerCase());
      setResendMessage(
        "If the account can receive a verification email, a new link has been requested. Check the server terminal in development.",
      );
    } catch (err) {
      setError(err.message || "Unable to request another verification link.");
    } finally {
      setResending(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-950 px-4 py-10 text-white">
      <section className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-8 shadow-xl">
        <Link
          to="/"
          className="mb-6 inline-flex text-sm text-slate-400 transition hover:text-white"
        >
          ← Back to Home
        </Link>

        <h1 className="text-3xl font-bold tracking-tight">QueueLess</h1>

        {status === "success" ? (
          <div className="mt-8">
            <h2 className="text-xl font-semibold">Email verified</h2>
            <p className="mt-3 text-sm leading-6 text-slate-300">
              Your email address has been verified. You can now sign in.
            </p>
            <Link
              to="/login"
              className="mt-6 block w-full rounded-lg bg-blue-600 px-4 py-3 text-center font-semibold text-white transition hover:bg-blue-500"
            >
              Sign in
            </Link>
          </div>
        ) : (
          <div className="mt-8">
            <h2 className="text-xl font-semibold">Verify your email</h2>

            {status === "idle" && token ? (
              <>
                <p className="mt-3 text-sm leading-6 text-slate-400">
                  Select the button below to verify your email address.
                </p>
                <button
                  type="button"
                  onClick={handleVerify}
                  className="mt-6 w-full rounded-lg bg-blue-600 px-4 py-3 font-semibold text-white transition hover:bg-blue-500"
                >
                  Verify email
                </button>
              </>
            ) : null}

            {status === "verifying" && (
              <p className="mt-4 text-sm text-slate-300" role="status">
                Verifying your email...
              </p>
            )}

            {(!token || status === "failed") && (
              <div className="mt-4">
                <p className="text-sm leading-6 text-slate-400">
                  {!token
                    ? "The verification link does not contain a token, or the link is incomplete."
                    : "This verification link could not be used. It may be invalid or expired."}
                </p>

                <form onSubmit={handleResend} className="mt-6 space-y-4">
                  <div>
                    <label
                      htmlFor="resendEmail"
                      className="mb-2 block text-sm font-medium text-slate-300"
                    >
                      Registration email
                    </label>
                    <input
                      id="resendEmail"
                      type="email"
                      autoComplete="email"
                      maxLength={255}
                      required
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      placeholder="Enter your email"
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-4 py-3 text-white outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={resending}
                    className="w-full rounded-lg border border-slate-600 px-4 py-3 font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {resending
                      ? "Requesting link..."
                      : "Request another verification link"}
                  </button>
                </form>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="mt-5 rounded-lg border border-red-700 bg-red-950/40 p-3 text-sm text-red-300"
              >
                {error}
              </div>
            )}

            {resendMessage && (
              <div
                role="status"
                className="mt-5 rounded-lg border border-blue-800 bg-blue-950/40 p-3 text-sm text-blue-200"
              >
                {resendMessage}
              </div>
            )}

            <p className="mt-6 text-center text-sm text-slate-400">
              Already verified?{" "}
              <Link
                to="/login"
                className="font-medium text-blue-400 hover:text-blue-300"
              >
                Sign in
              </Link>
            </p>
          </div>
        )}
      </section>
    </main>
  );
}
