import { Suspense } from 'react';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

import { CuratorLoginForm } from '@/components/curator/CuratorLoginForm';
import { getCuratorSession } from '@/lib/auth';

export const metadata: Metadata = {
  title: 'Curator Access — Our Story',
  robots: {
    index: false,
    follow: false,
  },
};

function CuratorFormSkeleton() {
  return (
    <div
      aria-busy="true"
      className="mt-10 space-y-6 border-t border-[#F4F2EE]/14 pt-8"
    >
      <div className="space-y-2">
        <div className="h-3 w-28 animate-pulse bg-[#F4F2EE]/10" />
        <div className="h-[44px] w-full animate-pulse border border-[#F4F2EE]/10 bg-[#171513]" />
      </div>
      <div className="space-y-2">
        <div className="h-3 w-24 animate-pulse bg-[#F4F2EE]/10" />
        <div className="h-[44px] w-full animate-pulse border border-[#F4F2EE]/10 bg-[#171513]" />
      </div>
      <div className="pt-2">
        <div className="h-[44px] w-full animate-pulse bg-[#A68A64]/30" />
      </div>
    </div>
  );
}

async function CuratorAccessGate() {
  const session = await getCuratorSession();
  if (session) {
    redirect('/');
  }

  return <CuratorLoginForm />;
}

export default function CuratorPage() {
  return (
    <main className="flex min-h-screen flex-col justify-center bg-[#11100F] px-6 py-16 text-[#F4F2EE]">
      <section
        aria-labelledby="curator-access-heading"
        className="mx-auto w-full max-w-md border border-[#F4F2EE]/14 bg-[#141311] p-7 sm:p-10"
      >
        <header>
          <p className="font-mono text-[11px] uppercase tracking-[0.24em] text-[#A68A64]">
            PRIVATE ARCHIVE MANAGEMENT
          </p>
          <h1
            id="curator-access-heading"
            className="mt-3 font-serif text-4xl tracking-tight text-balance text-[#F4F2EE] sm:text-5xl"
          >
            CURATOR ACCESS
          </h1>
        </header>

        <Suspense fallback={<CuratorFormSkeleton />}>
          <CuratorAccessGate />
        </Suspense>
      </section>
    </main>
  );
}
