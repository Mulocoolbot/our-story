'use client';

import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { CuratorExhibitsTab } from '@/components/curator/CuratorExhibitsTab';
import { CuratorRoomsTab } from '@/components/curator/CuratorRoomsTab';
import { useMuseumStore } from '@/store/useMuseumStore';

type StudioTab = 'rooms' | 'exhibits';

export function CuratorSidebar() {
  const curator = useMuseumStore((state) => state.curator);
  const isSidebarOpen = useMuseumStore((state) => state.isSidebarOpen);
  const setSidebarOpen = useMuseumStore((state) => state.setSidebarOpen);
  const setCurator = useMuseumStore((state) => state.setCurator);

  const [activeTab, setActiveTab] = useState<StudioTab>('rooms');
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  useEffect(() => {
    if (!curator || !isSidebarOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSidebarOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [curator, isSidebarOpen, setSidebarOpen]);

  if (!curator || !isSidebarOpen) {
    return null;
  }

  async function handleLogout() {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Clear local curator state even if network request fails.
    } finally {
      setIsLoggingOut(false);
      setSidebarOpen(false);
      setCurator(null);
    }
  }

  return (
    <aside
      aria-label="Curator Studio"
      onWheel={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
      className="fixed inset-y-0 right-0 z-50 flex w-full max-w-[400px] flex-col border-l border-[#A68A64]/30 bg-[#141312]/95 text-[#F4F2EE] backdrop-blur-md"
    >
      <header className="border-b border-[#A68A64]/25 px-6 py-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.24em] text-[#A68A64]">
              CURATOR STUDIO
            </p>
            <h2 className="mt-1 font-serif text-2xl tracking-tight text-[#F4F2EE]">
              {curator.displayName}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isLoggingOut}
              onClick={() => void handleLogout()}
              className="min-h-[44px] border border-[#F4F2EE]/18 px-3 font-mono text-[10px] uppercase tracking-[0.18em] text-[#F4F2EE]/75 transition-all duration-150 hover:border-[#A68A64] hover:text-[#A68A64] active:scale-[0.98] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A68A64]"
            >
              {isLoggingOut ? 'EXITING...' : 'LOGOUT'}
            </button>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              aria-label="Close Curator Studio"
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center border border-[#A68A64]/30 text-[#F4F2EE] transition-all duration-150 hover:border-[#A68A64] hover:text-[#A68A64] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A68A64]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div
          role="tablist"
          aria-label="Curator management sections"
          className="mt-5 grid grid-cols-2 border border-[#F4F2EE]/14"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'rooms'}
            onClick={() => setActiveTab('rooms')}
            className={`min-h-[44px] font-mono text-[11px] uppercase tracking-[0.2em] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A68A64] ${
              activeTab === 'rooms'
                ? 'bg-[#A68A64] text-[#11100F]'
                : 'bg-transparent text-[#F4F2EE]/70 hover:text-[#F4F2EE]'
            }`}
          >
            ROOMS
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'exhibits'}
            onClick={() => setActiveTab('exhibits')}
            className={`min-h-[44px] border-l border-[#F4F2EE]/14 font-mono text-[11px] uppercase tracking-[0.2em] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A68A64] ${
              activeTab === 'exhibits'
                ? 'bg-[#A68A64] text-[#11100F]'
                : 'bg-transparent text-[#F4F2EE]/70 hover:text-[#F4F2EE]'
            }`}
          >
            EXHIBITS
          </button>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-6 py-6">
        {activeTab === 'rooms' ? <CuratorRoomsTab /> : <CuratorExhibitsTab />}
      </div>
    </aside>
  );
}
