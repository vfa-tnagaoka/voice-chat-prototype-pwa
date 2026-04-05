import { useState, useRef, useCallback } from 'react';
import * as webllm from '@mlc-ai/web-llm';

const MODEL_ID = "Qwen2.5-1.5B-Instruct-q4f16_1-MLC";

export function useWebLLM(onSentenceComplete: (sentence: string) => void) {
  const [isLoaded, setIsLoaded] = useState(false);
  const [loadProgress, setLoadProgress] = useState({ text: 'Not started', progress: 0 });
  const [error, setError] = useState<string | null>(null);
  
  const engineRef = useRef<webllm.MLCEngine | null>(null);

  const initEngine = useCallback(async () => {
    if (engineRef.current) return;

    try {
      setLoadProgress({ text: 'Initializing engine...', progress: 0.1 });
      
      const initProgressCallback = (report: webllm.InitProgressReport) => {
        setLoadProgress({ text: report.text, progress: report.progress });
      };

      const engine = await webllm.CreateMLCEngine(
        MODEL_ID,
        { initProgressCallback }, // MLCEngineConfig
        { context_window_size: 1024 } // ChatOptions
      );

      engineRef.current = engine;
      setIsLoaded(true);
      setLoadProgress({ text: 'Ready', progress: 1 });
    } catch (err: any) {
      console.error("Failed to initialize WebLLM", err);
      setError(err.message || String(err));
    }
  }, []);

  const clearCache = useCallback(async () => {
    try {
      if (engineRef.current) {
        await engineRef.current.unload();
        engineRef.current = null;
        setIsLoaded(false);
      }
      
      // Attempt to clear caches used by webllm
      const cacheKeys = await caches.keys();
      for (const key of cacheKeys) {
        if (key.includes('webllm')) {
          await caches.delete(key);
        }
      }
      // Also try broad delete for MLC cache if the naming differs
      try {
        await caches.delete('tvmjs');
      } catch(e) {}
      
      console.log('Cache cleared successfully');
      setLoadProgress({ text: 'Cache cleared', progress: 0 });
    } catch (err: any) {
      console.error("Cache clear failed", err);
      setError("Failed to clear cache");
    }
  }, []);

  const unloadEngine = useCallback(async () => {
    if (engineRef.current) {
      await engineRef.current.unload();
      engineRef.current = null;
      setIsLoaded(false);
      setLoadProgress({ text: 'Unloaded', progress: 0 });
    }
  }, []);

  const generateResponseStream = useCallback(async (
    text: string, 
    language: 'en-US' | 'ja-JP',
    onStartResponse: () => void,
    onComplete: () => void
  ) => {
    if (!engineRef.current) return;

    try {
      const systemPrompt = language === 'ja-JP' 
        ? 'You are a helpful, succinct AI voice assistant. Speak short sentences entirely in Japanese.'
        : 'You are a helpful, succinct AI voice assistant. Speak short sentences entirely in English.';

      const messages: webllm.ChatCompletionMessageParam[] = [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: text }
      ];

      const chunks = await engineRef.current.chat.completions.create({
        messages,
        temperature: 0.7,
        max_tokens: 100, // Short responses for the voice assistant
        stream: true,
      });

      let sentenceBuffer = "";
      let hasStarted = false;

      for await (const chunk of chunks) {
        const content = chunk.choices[0]?.delta.content;
        if (content) {
          if (!hasStarted) {
            onStartResponse();
            hasStarted = true;
          }
          
          sentenceBuffer += content;
          // Trigger speaking on sentence-ending punctuation
          if (/[.!?。！？\n]/.test(sentenceBuffer)) {
            const sentence = sentenceBuffer.trim();
            if (sentence.length > 0) {
              onSentenceComplete(sentence);
            }
            sentenceBuffer = ""; // Reset buffer
          }
        }
      }

      // Flush any remaining text in the buffer
      if (sentenceBuffer.trim().length > 0) {
        onSentenceComplete(sentenceBuffer.trim());
      }
      
    } catch (err: any) {
      console.error("Generation error", err);
      setError(err?.message || "Error generating response");
    } finally {
      onComplete();
    }
  }, [onSentenceComplete]);


  return {
    isLoaded,
    loadProgress,
    error,
    initEngine,
    clearCache,
    unloadEngine,
    generateResponseStream
  };
}
