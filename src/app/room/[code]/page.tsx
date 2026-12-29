'use client';

import React, { Suspense, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useGameStore } from '@/store/useGameStore';

function RoomInviteHandler() {
  const params = useParams<{ code: string }>();
  const router = useRouter();
  const setPendingRoomCode = useGameStore((s) => s.setPendingRoomCode);
  const setPhase = useGameStore((s) => s.setPhase);

  useEffect(() => {
    const code = typeof params?.code === 'string' ? params.code : '';
    if (code) {
      setPendingRoomCode(code);
      setPhase('rooms');
    }
    router.replace('/');
  }, [params?.code, router, setPendingRoomCode, setPhase]);

  return (
    <div className="min-h-screen bg-[#070d12] flex items-center justify-center text-xs font-bold uppercase tracking-widest text-slate-400">
      Opening room lobby...
    </div>
  );
}

export default function RoomInvitePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#070d12] flex items-center justify-center text-xs font-bold uppercase tracking-widest text-slate-400">
          Opening room lobby...
        </div>
      }
    >
      <RoomInviteHandler />
    </Suspense>
  );
}
