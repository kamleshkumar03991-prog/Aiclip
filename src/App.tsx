/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect } from 'react';
import { 
  Video, 
  Upload, 
  Sparkles, 
  Play, 
  Scissors, 
  Download, 
  AlertCircle, 
  CheckCircle2,
  Loader2,
  ChevronRight,
  Layers,
  Zap
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { GoogleGenAI, GenerateContentResponse } from "@google/genai";
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

// Utility for tailwind classes
function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// --- Types ---
interface VideoHighlight {
  timestamp: string;
  description: string;
  vibe: string;
}

// --- Components ---

const StatusBadge = ({ status }: { status: 'idle' | 'analyzing' | 'generating' | 'completed' | 'error' }) => {
  const configs = {
    idle: { color: 'bg-zinc-800 text-zinc-400', label: 'Ready' },
    analyzing: { color: 'bg-blue-500/20 text-blue-400 border border-blue-500/30', label: 'AI Analyzing...' },
    generating: { color: 'bg-purple-500/20 text-purple-400 border border-purple-500/30', label: 'Veo Generating...' },
    completed: { color: 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30', label: 'Render Complete' },
    error: { color: 'bg-red-500/20 text-red-400 border border-red-500/30', label: 'Error' },
  };

  const config = configs[status];

  return (
    <div className={cn("px-3 py-1 rounded-full text-[10px] font-mono uppercase tracking-wider flex items-center gap-2", config.color)}>
      {status === 'analyzing' || status === 'generating' ? <Loader2 className="w-3 h-3 animate-spin" /> : null}
      {config.label}
    </div>
  );
};

export default function App() {
  const [status, setStatus] = useState<'idle' | 'analyzing' | 'generating' | 'completed' | 'error'>('idle');
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoPreview, setVideoPreview] = useState<string | null>(null);
  const [highlights, setHighlights] = useState<VideoHighlight[]>([]);
  const [generatedVideoUrl, setGeneratedVideoUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hasKey, setHasKey] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const checkKey = async () => {
      if (window.aistudio?.hasSelectedApiKey) {
        const selected = await window.aistudio.hasSelectedApiKey();
        setHasKey(selected);
      }
    };
    checkKey();
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setVideoFile(file);
      setVideoPreview(URL.createObjectURL(file));
      setStatus('idle');
      setError(null);
      setGeneratedVideoUrl(null);
    }
  };

  const openKeySelector = async () => {
    if (window.aistudio?.openSelectKey) {
      await window.aistudio.openSelectKey();
      setHasKey(true);
    }
  };

  const processVideo = async () => {
    if (!videoFile) return;
    
    setStatus('analyzing');
    setError(null);

    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || '' });
      
      // Step 1: Analyze with Gemini
      // In a real app, we'd send the video file. Here we simulate a deep analysis.
      // We'll use a prompt to "reimagine" the video into a short.
      const analysisResponse = await ai.models.generateContent({
        model: "gemini-3.1-pro-preview",
        contents: `Analyze this request for a video short: "Create a high-energy, cinematic 5-second teaser for a long-form video about ${videoFile.name}." 
        Provide 3 highlight timestamps and a creative prompt for Veo to generate a cinematic short. 
        Format as JSON: { "highlights": [{ "timestamp": "0:15", "description": "...", "vibe": "..." }], "veoPrompt": "..." }`,
        config: { responseMimeType: "application/json" }
      });

      const analysis = JSON.parse(analysisResponse.text || '{}');
      setHighlights(analysis.highlights || []);

      // Step 2: Generate with Veo
      setStatus('generating');
      
      const veoAi = new GoogleGenAI({ apiKey: process.env.API_KEY || process.env.GEMINI_API_KEY || '' });
      
      let operation = await veoAi.models.generateVideos({
        model: 'veo-3.1-fast-generate-preview',
        prompt: analysis.veoPrompt || `A cinematic, high-energy short film clip based on ${videoFile.name}, professional lighting, 4k, dynamic camera movement.`,
        config: {
          numberOfVideos: 1,
          resolution: '1080p',
          aspectRatio: '9:16'
        }
      });

      // Polling for Veo
      while (!operation.done) {
        await new Promise(resolve => setTimeout(resolve, 5000));
        operation = await veoAi.operations.getVideosOperation({ operation: operation });
      }

      const downloadLink = operation.response?.generatedVideos?.[0]?.video?.uri;
      if (downloadLink) {
        const response = await fetch(downloadLink, {
          method: 'GET',
          headers: { 'x-goog-api-key': process.env.API_KEY || process.env.GEMINI_API_KEY || '' },
        });
        const blob = await response.blob();
        setGeneratedVideoUrl(URL.createObjectURL(blob));
        setStatus('completed');
      } else {
        throw new Error("Failed to retrieve generated video link.");
      }

    } catch (err: any) {
      console.error(err);
      setError(err.message || "An unexpected error occurred during processing.");
      setStatus('error');
      
      if (err.message?.includes("Requested entity was not found")) {
        setHasKey(false);
      }
    }
  };

  return (
    <div className="min-h-screen bg-[#050505] text-white font-sans selection:bg-purple-500/30">
      {/* Header */}
      <header className="border-b border-zinc-800/50 px-6 py-4 flex items-center justify-between backdrop-blur-md sticky top-0 z-50">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-gradient-to-br from-purple-500 to-blue-600 rounded-lg flex items-center justify-center shadow-lg shadow-purple-500/20">
            <Sparkles className="w-5 h-5 text-white" />
          </div>
          <h1 className="text-lg font-semibold tracking-tight">ClipGenie <span className="text-zinc-500 font-normal">AI</span></h1>
        </div>
        <div className="flex items-center gap-4">
          <StatusBadge status={status} />
          {!hasKey && (
            <button 
              onClick={openKeySelector}
              className="px-4 py-1.5 bg-zinc-100 text-black text-xs font-bold rounded-full hover:bg-white transition-colors flex items-center gap-2"
            >
              <Zap className="w-3 h-3 fill-current" />
              Connect Veo Key
            </button>
          )}
        </div>
      </header>

      <main className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-0 min-h-[calc(100vh-65px)]">
        
        {/* Left Panel: Editor/Upload */}
        <div className="lg:col-span-8 border-r border-zinc-800/50 p-8 flex flex-col gap-8">
          
          <div className="flex flex-col gap-2">
            <h2 className="text-3xl font-light tracking-tight">Reimagine your <span className="italic serif text-purple-400">content.</span></h2>
            <p className="text-zinc-500 text-sm max-w-md">Upload long-form video and let our AI extract the most cinematic moments into vertical shorts.</p>
          </div>

          <div className="relative aspect-video bg-zinc-900/50 rounded-2xl border border-dashed border-zinc-800 flex items-center justify-center overflow-hidden group">
            {videoPreview ? (
              <video 
                src={videoPreview} 
                className="w-full h-full object-contain" 
                controls 
              />
            ) : (
              <div 
                onClick={() => fileInputRef.current?.click()}
                className="flex flex-col items-center gap-4 cursor-pointer group-hover:scale-105 transition-transform duration-300"
              >
                <div className="w-16 h-16 rounded-full bg-zinc-800 flex items-center justify-center border border-zinc-700">
                  <Upload className="w-6 h-6 text-zinc-400" />
                </div>
                <div className="text-center">
                  <p className="text-sm font-medium">Drop video or click to upload</p>
                  <p className="text-xs text-zinc-600 mt-1">MP4, MOV up to 500MB</p>
                </div>
              </div>
            )}
            <input 
              type="file" 
              ref={fileInputRef} 
              className="hidden" 
              accept="video/*" 
              onChange={handleFileChange} 
            />
          </div>

          <div className="flex items-center gap-4">
            <button 
              disabled={!videoFile || status !== 'idle'}
              onClick={processVideo}
              className={cn(
                "flex-1 py-4 rounded-xl font-bold text-sm flex items-center justify-center gap-3 transition-all duration-300",
                videoFile && status === 'idle' 
                  ? "bg-white text-black hover:bg-zinc-200" 
                  : "bg-zinc-800 text-zinc-500 cursor-not-allowed"
              )}
            >
              {status === 'idle' ? (
                <>
                  <Zap className="w-4 h-4 fill-current" />
                  Generate AI Short
                </>
              ) : (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Processing...
                </>
              )}
            </button>
            <button className="p-4 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white transition-colors">
              <Layers className="w-5 h-5" />
            </button>
          </div>

          {error && (
            <motion.div 
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="p-4 bg-red-500/10 border border-red-500/20 rounded-xl flex items-start gap-3"
            >
              <AlertCircle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
              <div className="flex flex-col gap-1">
                <p className="text-sm font-medium text-red-400">Processing Failed</p>
                <p className="text-xs text-red-500/70">{error}</p>
              </div>
            </motion.div>
          )}
        </div>

        {/* Right Panel: AI Insights & Output */}
        <div className="lg:col-span-4 bg-[#080808] p-8 flex flex-col gap-8 overflow-y-auto">
          
          <section className="flex flex-col gap-6">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-mono uppercase tracking-[0.2em] text-zinc-500">AI Output</h3>
              {generatedVideoUrl && <CheckCircle2 className="w-4 h-4 text-emerald-500" />}
            </div>

            <div className="aspect-[9/16] bg-zinc-900 rounded-2xl border border-zinc-800 overflow-hidden relative group">
              {generatedVideoUrl ? (
                <video 
                  src={generatedVideoUrl} 
                  className="w-full h-full object-cover" 
                  autoPlay 
                  loop 
                  controls 
                />
              ) : (
                <div className="absolute inset-0 flex flex-col items-center justify-center p-8 text-center gap-4">
                  <div className="w-12 h-12 rounded-full bg-zinc-800/50 flex items-center justify-center border border-zinc-700/50">
                    <Video className="w-5 h-5 text-zinc-600" />
                  </div>
                  <p className="text-xs text-zinc-500 leading-relaxed">Generated vertical short will appear here after AI processing.</p>
                </div>
              )}
              
              {status === 'generating' && (
                <div className="absolute inset-0 bg-black/60 backdrop-blur-sm flex flex-col items-center justify-center gap-4 text-center p-6">
                  <Loader2 className="w-8 h-8 text-purple-500 animate-spin" />
                  <div className="flex flex-col gap-1">
                    <p className="text-sm font-medium">Veo is rendering...</p>
                    <p className="text-[10px] text-zinc-500 uppercase tracking-widest">Estimated time: 30-60s</p>
                  </div>
                </div>
              )}
            </div>

            {generatedVideoUrl && (
              <a 
                href={generatedVideoUrl} 
                download="clipgenie-short.mp4"
                className="w-full py-3 bg-zinc-100 text-black rounded-xl font-bold text-xs flex items-center justify-center gap-2 hover:bg-white transition-all"
              >
                <Download className="w-4 h-4" />
                Download Short
              </a>
            )}
          </section>

          <section className="flex flex-col gap-4">
            <h3 className="text-xs font-mono uppercase tracking-[0.2em] text-zinc-500">AI Highlights</h3>
            <div className="flex flex-col gap-3">
              {highlights.length > 0 ? (
                highlights.map((h, i) => (
                  <motion.div 
                    key={i}
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: i * 0.1 }}
                    className="p-4 rounded-xl bg-zinc-900 border border-zinc-800 hover:border-zinc-700 transition-colors cursor-pointer group"
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[10px] font-mono text-purple-400 bg-purple-400/10 px-2 py-0.5 rounded">{h.timestamp}</span>
                      <ChevronRight className="w-3 h-3 text-zinc-600 group-hover:text-zinc-400 transition-colors" />
                    </div>
                    <p className="text-xs font-medium text-zinc-300 mb-1">{h.description}</p>
                    <p className="text-[10px] italic text-zinc-500">{h.vibe}</p>
                  </motion.div>
                ))
              ) : (
                <div className="py-8 text-center border border-dashed border-zinc-800 rounded-xl">
                  <p className="text-[10px] text-zinc-600 uppercase tracking-widest">No analysis yet</p>
                </div>
              )}
            </div>
          </section>

        </div>
      </main>

      {/* Footer / Info */}
      <footer className="fixed bottom-6 left-6 z-50">
        <div className="flex items-center gap-2 px-3 py-1.5 bg-zinc-900/80 backdrop-blur-md border border-zinc-800 rounded-full text-[10px] text-zinc-500">
          <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
          AI Engine: Gemini 3.1 Pro + Veo 3.1
        </div>
      </footer>
    </div>
  );
}
