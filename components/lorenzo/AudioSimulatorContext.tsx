'use client';

import React, { createContext, useContext, useState, useCallback } from 'react';

interface AudioContextType {
  isVoiceOverActive: boolean;
  toggleVoiceOver: () => void;
  speak: (text: string) => void;
  lastAnnouncement: string;
}

const AudioContext = createContext<AudioContextType>({
  isVoiceOverActive: false,
  toggleVoiceOver: () => {},
  speak: () => {},
  lastAnnouncement: '',
});

export function useAudioSimulator() {
  return useContext(AudioContext);
}

export function AudioSimulatorProvider({ children }: { children: React.ReactNode }) {
  const [isVoiceOverActive, setIsVoiceOverActive] = useState<boolean>(false);
  const [lastAnnouncement, setLastAnnouncement] = useState<string>('Screen reader initialized. Ready.');

  const speak = useCallback(
    (text: string) => {
      setLastAnnouncement(text);
      if (!isVoiceOverActive) return;

      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.rate = 1.1;
        utterance.pitch = 1.0;
        utterance.volume = 0.8;
        window.speechSynthesis.speak(utterance);
      }
    },
    [isVoiceOverActive]
  );

  const toggleVoiceOver = useCallback(() => {
    setIsVoiceOverActive((prev) => {
      const next = !prev;
      if (next) {
        speak('VoiceOver activated. Navigating BarrierLens accessibility engine.');
      } else {
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          window.speechSynthesis.cancel();
        }
      }
      return next;
    });
  }, [speak]);

  return (
    <AudioContext.Provider
      value={{
        isVoiceOverActive,
        toggleVoiceOver,
        speak,
        lastAnnouncement,
      }}
    >
      {children}
    </AudioContext.Provider>
  );
}
