'use client';

import React from 'react';
import AwardsScreen from '@/components/AwardsScreen';
import DraftRoom from '@/components/DraftRoom';
import FreeModeScreen from '@/components/FreeModeScreen';
import QuickMatchScreen from '@/components/QuickMatchScreen';
import SeasonSimulator from '@/components/SeasonSimulator';
import SetupScreen from '@/components/SetupScreen';
import SquadXIBuilder from '@/components/SquadXIBuilder';
import TopBar from '@/components/TopBar';
import { useGameStore } from '@/store/useGameStore';

export default function Home() {
  const phase = useGameStore((s) => s.phase);

  const renderScreen = () => {
    switch (phase) {
      case 'free_mode':
        return <FreeModeScreen />;
      case 'quick_match':
        return <QuickMatchScreen />;
      case 'draft':
        return <DraftRoom />;
      case 'xi_builder':
        return <SquadXIBuilder />;
      case 'season':
      case 'table':
      case 'playoffs':
        return <SeasonSimulator />;
      case 'awards':
        return <AwardsScreen />;
      case 'setup':
      default:
        return <SetupScreen />;
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#070d12]">
      <TopBar />
      <main className="flex-1">{renderScreen()}</main>
    </div>
  );
}
