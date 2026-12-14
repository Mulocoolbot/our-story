'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

interface LoginResponseBody {
  authenticated?: boolean;
  error?: string;
}

export function CuratorLoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;

    setErrorMessage(null);
    setIsSubmitting(true);

    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim(),
          password,
        }),
      });

      const data = (await response
        .json()
        .catch(() => null)) as LoginResponseBody | null;

      if (!response.ok || !data?.authenticated) {
        setErrorMessage(data?.error ?? 'Invalid credentials.');
        setIsSubmitting(false);
        return;
      }

      router.replace('/');
      router.refresh();
    } catch {
      setErrorMessage(
        'Unable to reach the authentication service. Please try again.'
      );
      setIsSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="mt-10 border-t border-[#F4F2EE]/14 pt-8"
      noValidate
    >
      <div className="space-y-6">
        <div>
          <label
            htmlFor="curator-email"
            className="block font-mono text-[11px] uppercase tracking-[0.2em] text-[#F4F2EE]/72"
          >
            EMAIL ADDRESS
          </label>
          <input
            id="curator-email"
            name="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              if (errorMessage) setErrorMessage(null);
            }}
            disabled={isSubmitting}
            placeholder="curator@archive.local"
            className="mt-2 min-h-[44px] w-full border border-[#F4F2EE]/18 bg-[#171513] px-3.5 py-2.5 font-sans text-[15px] text-[#F4F2EE] placeholder:text-[#F4F2EE]/30 transition-colors duration-150 focus-visible:border-[#A68A64] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A68A64]/40 disabled:opacity-50"
          />
        </div>

        <div>
          <label
            htmlFor="curator-password"
            className="block font-mono text-[11px] uppercase tracking-[0.2em] text-[#F4F2EE]/72"
          >
            PASSWORD
          </label>
          <input
            id="curator-password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => {
              setPassword(event.target.value);
              if (errorMessage) setErrorMessage(null);
            }}
            disabled={isSubmitting}
            placeholder="Enter private passphrase"
            className="mt-2 min-h-[44px] w-full border border-[#F4F2EE]/18 bg-[#171513] px-3.5 py-2.5 font-sans text-[15px] text-[#F4F2EE] placeholder:text-[#F4F2EE]/30 transition-colors duration-150 focus-visible:border-[#A68A64] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A68A64]/40 disabled:opacity-50"
          />
        </div>

        {errorMessage ? (
          <p
            role="alert"
            aria-live="polite"
            className="border-l-2 border-[#A68A64] bg-[#1D1A17] px-3.5 py-2.5 font-sans text-sm leading-relaxed text-[#F4F2EE]/90"
          >
            {errorMessage}
          </p>
        ) : null}

        <div className="pt-2">
          <button
            type="submit"
            disabled={isSubmitting}
            className="min-h-[44px] w-full border border-[#A68A64] bg-[#A68A64] px-5 py-3 font-mono text-xs font-medium uppercase tracking-[0.22em] text-[#11100F] transition-all duration-150 hover:bg-[#b59973] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A68A64] focus-visible:ring-offset-2 focus-visible:ring-offset-[#11100F]"
          >
            {isSubmitting ? 'VERIFYING...' : 'SIGN IN'}
          </button>
        </div>
      </div>

      <div className="mt-8 flex justify-center border-t border-[#F4F2EE]/10 pt-6">
        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center px-3 font-mono text-[11px] uppercase tracking-[0.22em] text-[#F4F2EE]/60 transition-all duration-150 hover:text-[#A68A64] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A68A64]"
        >
          RETURN TO MUSEUM
        </Link>
      </div>
    </form>
  );
}
