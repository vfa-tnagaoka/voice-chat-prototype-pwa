Development Instructions: Local LLM Voice Assistant PWA
Project Overview
Build a proof-of-concept (PoC) web application that allows hands-free voice conversation with a local LLM (Qwen2.5-1.5B) running entirely in the browser using WebLLM.

Tech Stack
Frontend: React or Vanilla JS (Keep it lightweight)

LLM Engine: @mlc-ai/web-llm

Inference: WebGPU (Required)

Voice: Web Speech API (SpeechRecognition & SpeechSynthesis)

Deployment: Vercel

Key Functional Requirements
1. Model Lifecycle & Storage Management
Implement CreateMLCEngine to load "Qwen2.5-1.5B-Instruct-q4f16_1-MLC".

Progress UI: Show a detailed progress bar during the initial ~1.2GB download.

Explicit Cleanup: Provide a "Clear Local Cache" button that calls caches.delete() to remove model weights and free up user storage.

Memory Safety: Ensure engine.unload() is available to prevent "overheating" when the app is idle.

2. Streaming TTS (Sentence-by-Sentence)
To reduce latency, do not wait for the full LLM response.

Logic: Buffer the LLM stream and trigger window.speechSynthesis.speak() as soon as a sentence-ending punctuation (., !, ?, 。, ！, ？) is detected.

Queue Management: Ensure sentences are spoken in the correct order without overlapping.

3. Hands-free Voice Loop
Implement a state machine: IDLE -> LISTENING -> THINKING -> SPEAKING -> LISTENING (Loop).

Automatically restart SpeechRecognition after the TTS finishes speaking.

iOS Compatibility & Performance Optimization (Critical)
1. The "Silent Start" Hack
iOS restricts SpeechSynthesis and AudioContext unless triggered by a user gesture.

Requirement: When the user clicks the "Start Conversation" button, play a 0.5-second silent audio file or a short "ping" sound immediately. This "unlocks" the audio channel for subsequent automated responses.

2. Battery & Heat Management
Constraint: Since this is a mobile-first app, limit the max_window_size (context window) to 1024 tokens to prevent the GPU from thermal throttling.

Auto-Stop: Implement an inactivity timer (e.g., 3 minutes) that stops the engine if no voice is detected.

Implementation Details for Developers
Basic Code Structure (Reference)
JavaScript
// iOS Audio Unlock
const unlockAudio = () => {
    const utterance = new SpeechSynthesisUtterance("");
    window.speechSynthesis.speak(utterance);
};

// Sentence-based Streaming TTS Logic
let sentenceBuffer = "";
const onTextChunk = (chunk) => {
    sentenceBuffer += chunk;
    if (/[.!?。！]/ .test(sentenceBuffer)) {
        speak(sentenceBuffer.trim());
        sentenceBuffer = "";
    }
};
Deployment Instructions (Vercel)
Ensure output directory includes a manifest.json for PWA support.

Cross-Origin Headers: Vercel must serve the following headers via vercel.json to enable WebGPU and SharedArrayBuffer:

JSON
{
  "headers": [
    {
      "source": "/(.*)",
      "headers": [
        { "key": "Cross-Origin-Opener-Policy", "value": "same-origin" },
        { "key": "Cross-Origin-Embedder-Policy", "value": "credentialless" }
      ]
    }
  ]
}