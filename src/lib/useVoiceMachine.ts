import { useState, useEffect, useRef, useCallback } from 'react';

export type MachineState = 'IDLE' | 'LISTENING' | 'THINKING' | 'SPEAKING';

interface UseVoiceMachineProps {
  onSpeechResult: (text: string) => void;
  inactivityTimeoutMs?: number;
  language: 'en-US' | 'ja-JP';
}

export function useVoiceMachine({ onSpeechResult, inactivityTimeoutMs = 180000, language }: UseVoiceMachineProps) {
  const [state, setState] = useState<MachineState>('IDLE');
  const [transcript, setTranscript] = useState('');
  
  const recognitionRef = useRef<any>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stateRef = useRef<MachineState>('IDLE');

  // Keep stateRef synced with state
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const stopMachine = useCallback(() => {
    setState('IDLE');
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    if (recognitionRef.current) {
      try { recognitionRef.current.stop(); } catch (e) {}
    }
    window.speechSynthesis.cancel();
  }, []);

  const resetInactivityTimeout = useCallback(() => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => {
      console.log("Inactivity timeout reached. Stopping...");
      stopMachine();
    }, inactivityTimeoutMs);
  }, [inactivityTimeoutMs, stopMachine]);

  // Initialize SpeechRecognition ONCE
  useEffect(() => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      console.warn("SpeechRecognition not supported in this browser.");
      return;
    }
    
    const recognition = new SpeechRecognition();
    recognition.continuous = false; // Sentence by sentence
    recognition.interimResults = true;
    // initial lang, will be synced by the effect below
    recognition.lang = language;

    recognition.onresult = (event: any) => {
      let finalTranscript = '';
      let interimTranscript = '';
      
      for (let i = event.resultIndex; i < event.results.length; ++i) {
        if (event.results[i].isFinal) {
          finalTranscript += event.results[i][0].transcript;
        } else {
          interimTranscript += event.results[i][0].transcript;
        }
      }
      
      setTranscript(finalTranscript || interimTranscript);
      
      if (finalTranscript) {
        onSpeechResult(finalTranscript);
        setState('THINKING');
        resetInactivityTimeout();
        try { recognition.stop(); } catch (e) {}
      }
    };

    recognition.onerror = (event: any) => {
      if (event.error === 'aborted') {
        // 'aborted' is expected when we manually call stop(), or sometimes when audio input is grabbed.
        return; 
      }
      console.error("Speech Recognition Error:", event.error);
      if (event.error === 'no-speech') {
        if (stateRef.current === 'LISTENING') {
          try { recognition.start(); } catch (e) {}
        }
      } else {
        setState('IDLE');
      }
    };

    recognition.onend = () => {
      if (stateRef.current === 'LISTENING') {
        try {
          recognition.start();
        } catch (e) {
          console.error("Failed to restart recognition on end", e);
        }
      }
    };

    recognitionRef.current = recognition;

    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.abort();
      }
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, [onSpeechResult, resetInactivityTimeout]); // Do NOT depend on 'state'

  // Sync language to the recognition instance
  useEffect(() => {
    if (recognitionRef.current) {
      recognitionRef.current.lang = language;
    }
  }, [language]);

  // Handle explicitly triggering listening
  useEffect(() => {
    if (!recognitionRef.current) return;
    if (state === 'LISTENING') {
      try {
        setTranscript('');
        recognitionRef.current.start();
      } catch (e) {}
    } else if (state === 'IDLE' || state === 'SPEAKING' || state === 'THINKING') {
      try {
        recognitionRef.current.stop();
      } catch (e) {}
    }
  }, [state]);

  const startMachine = useCallback(() => {
    setState('LISTENING');
    resetInactivityTimeout();
  }, [resetInactivityTimeout]);

  const transitionToSpeaking = useCallback(() => {
    setState('SPEAKING');
  }, []);

  const transitionToListening = useCallback(() => {
    setState('LISTENING');
    resetInactivityTimeout();
  }, [resetInactivityTimeout]);

  return {
    state,
    transcript,
    startMachine,
    stopMachine,
    transitionToSpeaking,
    transitionToListening,
  };
}
