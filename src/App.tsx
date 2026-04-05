import { useEffect, useRef, useState, useCallback } from 'react';
import { useVoiceMachine } from './lib/useVoiceMachine';
import { useWebLLM } from './lib/useWebLLM';
import { unlockAudio } from './lib/audioTokens';
import './index.css';

function App() {
  const [logs, setLogs] = useState<{role: 'user' | 'assistant', text: string}[]>([]);
  
  // TTS Queue handling
  const ttsQueueCount = useRef(0);
  const isGeneratingRef = useRef(false);

  const handleSentenceComplete = useCallback((sentence: string) => {
    if (!sentence) return;
    
    // Add to logs stream-like visually
    setLogs(prev => {
      const newLogs = [...prev];
      if (newLogs.length > 0 && newLogs[newLogs.length - 1].role === 'assistant') {
        newLogs[newLogs.length - 1].text += " " + sentence;
      } else {
        newLogs.push({ role: 'assistant', text: sentence });
      }
      return newLogs;
    });

    const utterance = new SpeechSynthesisUtterance(sentence);
    ttsQueueCount.current += 1;

    utterance.onend = () => {
      ttsQueueCount.current -= 1;
      // If no more utterances in queue and LLM finished generating
      if (ttsQueueCount.current === 0 && !isGeneratingRef.current) {
         voice.transitionToListening();
      }
    };
    
    utterance.onerror = (e) => {
      console.warn("TTS Error", e);
      ttsQueueCount.current -= 1;
      if (ttsQueueCount.current === 0 && !isGeneratingRef.current) {
        voice.transitionToListening();
      }
    };

    window.speechSynthesis.speak(utterance);
  }, []);

  const llm = useWebLLM(handleSentenceComplete);

  const handleSpeechResult = useCallback((text: string) => {
    setLogs(prev => [...prev, { role: 'user', text }]);
    isGeneratingRef.current = true;
    
    llm.generateResponseStream(
      text,
      () => {
        // First chunk started
        voice.transitionToSpeaking();
      },
      () => {
        // LLM generation complete
        isGeneratingRef.current = false;
        
        // If we didn't add anything to the TTS queue (maybe no text was spoken), go right back
        if (ttsQueueCount.current === 0) {
          voice.transitionToListening();
        }
      }
    );
  }, [llm]);

  const voice = useVoiceMachine({
    onSpeechResult: handleSpeechResult,
    inactivityTimeoutMs: 180000 // 3 minutes auto-stop
  });

  const handleStartInteraction = () => {
    unlockAudio();
    if (!llm.isLoaded) {
      llm.initEngine();
    }
  };
  
  const handleStartVoice = () => {
    voice.startMachine();
  };

  const handleStop = () => {
    voice.stopMachine();
    window.speechSynthesis.cancel();
    ttsQueueCount.current = 0;
    isGeneratingRef.current = false;
  };

  const handleClearCache = () => {
    if (confirm("Are you sure you want to clear the 1.2GB model cache?")) {
      handleStop();
      setLogs([]);
      llm.clearCache();
    }
  };

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      llm.unloadEngine();
    };
  }, []);

  // UI rendering
  return (
    <div className="App dark-theme">
      <header className="app-header">
        <h1>Voice Assistant</h1>
        <div className="status-badge">
          Status: <span className={`state-${voice.state.toLowerCase()}`}>{voice.state}</span>
        </div>
      </header>

      <main className="app-main">
        {!llm.isLoaded ? (
          <div className="setup-container">
            <p className="description">
              Tap below to load the local Qwen 1.5B LLM directly into your browser using WebGPU. <br/>
              <em>Initial download is ~1.2GB.</em>
            </p>
            
            <button className="primary-btn pulse-glow" onClick={handleStartInteraction}>
              Initialize Engine
            </button>

            {llm.loadProgress.progress > 0 && (
              <div className="progress-bar-container">
                <div className="progress-bar" style={{ width: `${Math.round(llm.loadProgress.progress * 100)}%` }} />
                <span className="progress-text">
                  {Math.round(llm.loadProgress.progress * 100)}% - {llm.loadProgress.text}
                </span>
              </div>
            )}
            
            {llm.error && <p className="error-text">Error: {llm.error}</p>}
          </div>
        ) : (
          <div className="chat-interface">
            <div className="logs-container">
              {logs.length === 0 && (
                <div className="empty-state">
                  <p>Engine Loaded! Press 'Start Listening' to begin chatting.</p>
                </div>
              )}
              {logs.map((log, i) => (
                <div key={i} className={`log-entry ${log.role}`}>
                  <span className="role-label">{log.role === 'user' ? 'You' : 'Assistant'}</span>
                  <p>{log.text}</p>
                </div>
              ))}
              
              {voice.state === 'LISTENING' && (
                <div className="listening-indicator">Listening... {voice.transcript}</div>
              )}
              {voice.state === 'THINKING' && (
                <div className="thinking-indicator">Thinking...</div>
              )}
            </div>

            <div className="controls">
              {voice.state === 'IDLE' ? (
                <button className="primary-btn" onClick={handleStartVoice}>Start Listening</button>
              ) : (
                <button className="danger-btn" onClick={handleStop}>Stop</button>
              )}
            </div>
          </div>
        )}
      </main>

      <footer className="app-footer">
        <button className="text-btn danger-text" onClick={handleClearCache}>Clear Local Cache</button>
      </footer>
    </div>
  );
}

export default App;
