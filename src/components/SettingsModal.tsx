import { switchLLMProvider } from '../services/llmService';
import React, { useState, useEffect } from 'react';
import { 
  X, 
  Cpu, 
  ShieldCheck, 
  BookOpen, 
  SlidersHorizontal, 
  Key, 
  CheckCircle2, 
  AlertCircle, 
  Loader2, 
  Layers,
  Sparkles,
  DownloadCloud,
  RotateCcw,
  Trash2,
  AlertTriangle,
  Database
} from 'lucide-react';
import type { CitationOptions } from '../types/citation';
import { CITATION_STYLES } from '../services/citationFormatter';
import { testLLMConnection, DEFAULT_LLM_CONFIG, type LLMConfig } from '../services/llmService';
import { getCartPapers, clearCart } from '../services/cartService';
import { getBinderItems, clearBinder } from '../services/binderService';
import { cleanAllUserData, cleanEverythingIncludingSettings } from '../services/projectService';
import {
  isWebGPUSupported,
  SAFE_UNRESTRICTED_WEBLM_MODELS,
  DEFAULT_WEBLM_MODEL,
  type WebLlmProgressReport,
} from '../services/webLlmTypes';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  options: CitationOptions;
  setOptions: React.Dispatch<React.SetStateAction<CitationOptions>>;
  llmConfig: LLMConfig;
  setLlmConfig: (config: LLMConfig) => void;
  sensitivity: 'all' | 'moderate' | 'high';
  setSensitivity: (s: 'all' | 'moderate' | 'high') => void;
  onResetResearchData?: () => void;
  onFullFactoryReset?: () => void;
  onCleanUserData?: () => void;
  onCleanEverything?: () => void;
}

interface SettingsSectionDef {
  id: 'llm' | 'quality' | 'citation' | 'claims' | 'data';
  number: string;
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  isDanger?: boolean;
}

const SETTINGS_SECTIONS: SettingsSectionDef[] = [
  {
    id: 'llm',
    number: '1',
    title: 'LLM Engine & Privacy',
    subtitle: 'Model & API key',
    icon: Cpu,
  },
  {
    id: 'quality',
    number: '2',
    title: 'Quality & Journal Filters',
    subtitle: 'SJR, OA & tiers',
    icon: ShieldCheck,
  },
  {
    id: 'citation',
    number: '3',
    title: 'Citation Formatting',
    subtitle: 'Styles & DOI tags',
    icon: BookOpen,
  },
  {
    id: 'claims',
    number: '4',
    title: 'Claim Detection',
    subtitle: 'Sensitivity limits',
    icon: SlidersHorizontal,
  },
  {
    id: 'data',
    number: '5',
    title: 'Clean Data & Reset',
    subtitle: 'Wipe & factory reset',
    icon: RotateCcw,
    isDanger: true,
  },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  options,
  setOptions,
  llmConfig,
  setLlmConfig,
  sensitivity,
  setSensitivity,
  onResetResearchData,
  onFullFactoryReset,
  onCleanUserData,
  onCleanEverything,
}) => {
  const [activeTab, setActiveTab] = useState<'llm' | 'quality' | 'citation' | 'claims' | 'data'>('llm');
  const [tempLLMConfig, setTempLLMConfig] = useState<LLMConfig>(llmConfig);
  const [isTesting, setIsTesting] = useState(false);
  const [webLlmProgress, setWebLlmProgress] = useState<WebLlmProgressReport | null>(null);
  const [isPreloadingWebLlm, setIsPreloadingWebLlm] = useState(false);
  const [testResult, setTestResult] = useState<{
    success?: boolean;
    message?: string;
    latencyMs?: number;
    availableModels?: string[];
  } | null>(null);
  const [resetStatus, setResetStatus] = useState<{ message: string; type: 'success' | 'info' | 'error' } | null>(null);
  const [showConfirmUserData, setShowConfirmUserData] = useState(false);
  const [showConfirmFactory, setShowConfirmFactory] = useState(false);
  const [cartCount, setCartCount] = useState<number>(() => getCartPapers().length);
  const [binderCount, setBinderCount] = useState<number>(() => getBinderItems().length);

  useEffect(() => {
    if (isOpen) {
      setCartCount(getCartPapers().length);
      setBinderCount(getBinderItems().length);
      setResetStatus(null);
      setShowConfirmFactory(false);
      setTempLLMConfig(llmConfig);
    }
  }, [isOpen, llmConfig]);

  useEffect(() => {
    let unsubscribe: (() => void) | undefined;
    import('../services/webLlmService').then(({ subscribeWebLlmProgress }) => {
      unsubscribe = subscribeWebLlmProgress((report) => {
        setWebLlmProgress(report);
      });
    });
    return () => {
      unsubscribe?.();
    };
  }, []);

  const handlePreloadWebLlm = async () => {
    setIsPreloadingWebLlm(true);
    try {
      const { getWebLlmEngine } = await import('../services/webLlmService');
      const isValidWebLlmModel = SAFE_UNRESTRICTED_WEBLM_MODELS.some(m => m.id === tempLLMConfig.model);
      const modelId = isValidWebLlmModel ? tempLLMConfig.model! : DEFAULT_WEBLM_MODEL;
      if (tempLLMConfig.model !== modelId) {
        setTempLLMConfig(prev => ({ ...prev, model: modelId }));
      }
      await getWebLlmEngine(modelId, (rep) => {
        setWebLlmProgress(rep);
      });
    } catch (e: any) {
      console.error('WebLLM preload error:', e);
      setWebLlmProgress({
        progress: 0,
        text: `Error: ${e.message}`,
        isComplete: false,
        error: e.message,
      });
    } finally {
      setIsPreloadingWebLlm(false);
    }
  };

  if (!isOpen) return null;

  const handleRunTest = async () => {
    setIsTesting(true);
    setTestResult(null);
    try {
      const res = await testLLMConnection(tempLLMConfig);
      setTestResult(res);
      if (res.availableModels && res.availableModels.length > 0 && !tempLLMConfig.model) {
        setTempLLMConfig((prev) => ({ ...prev, model: res.availableModels![0] }));
      }
    } catch (err: any) {
      setTestResult({
        success: false,
        message: err.message || 'Connection test failed.',
      });
    } finally {
      setIsTesting(false);
    }
  };

  const handleSaveAll = () => {
    try {
    localStorage.setItem('citation_filler_llm_config', JSON.stringify(tempLLMConfig));
    localStorage.setItem('scholarforge_citation_options', JSON.stringify(options));
    localStorage.setItem('scholarforge_claim_sensitivity', sensitivity);
    setLlmConfig(tempLLMConfig);
    onClose();
    } catch { setActiveTab('data'); setResetStatus({ type: 'error', message: 'Settings could not be saved. Browser storage may be full or unavailable. Existing project records have not been deleted.' }); }
  };

  const handleCleanUserData = async () => {
    clearCart();
    clearBinder();
    setCartCount(0);
    setBinderCount(0);
    setShowConfirmUserData(false);
    try {
      await cleanAllUserData();
    } catch (e) {
      console.error('Clean user data error', e);
    }
    onCleanUserData?.();
    onResetResearchData?.();
    setResetStatus({
      type: 'success',
      message: 'All user data (drafts, manuscripts, cart papers, binder clips, and tool states) has been permanently cleaned. Saved settings and API keys were preserved.'
    });
    setTimeout(() => {
      window.location.reload();
    }, 600);
  };

  const handleCleanEverything = async () => {
    clearCart();
    clearBinder();
    setCartCount(0);
    setBinderCount(0);
    setShowConfirmFactory(false);
    try {
      await cleanEverythingIncludingSettings();
    } catch (e) {
      console.error('Clean everything error', e);
      setResetStatus({
        type: 'error',
        message: 'Could not fully clear browser storage. Please check browser permissions.'
      });
      return;
    }
    setTempLLMConfig(DEFAULT_LLM_CONFIG);
    onCleanEverything?.();
    onFullFactoryReset?.();
    setResetStatus({
      type: 'success',
      message: 'Everything has been cleaned, including all user data and saved settings. ScholarForge has been restored to factory defaults.'
    });
    setTimeout(() => {
      window.location.reload();
    }, 600);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150">
      <div 
        className="w-full max-w-4xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-2xl shadow-2xl overflow-hidden max-h-[calc(100dvh-2rem)] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="shrink-0 px-4 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-lg bg-blue-900 text-white shadow-xs">
              <Cpu className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white font-serif">
                Master Studio Settings
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Consolidated configuration for LLM synthesis, quality filters, and citation rules
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close settings"
            className="shrink-0 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Navigation - All 5 sections clearly visible without horizontal scrolling */}
        <div className="shrink-0 p-3 sm:px-6 bg-slate-50/90 dark:bg-slate-950/80 border-b border-slate-200 dark:border-slate-800">
          <nav aria-label="Settings sections" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 text-xs">
            {SETTINGS_SECTIONS.map((section) => {
              const Icon = section.icon;
              const isActive = activeTab === section.id;
              return (
                <button
                  key={section.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(section.id);
                    if (section.id === 'data') {
                      setResetStatus(null);
                      setShowConfirmFactory(false);
                      setShowConfirmUserData(false);
                    }
                  }}
                  className={`group relative p-2.5 sm:p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-1.5 ${
                    section.id === 'data' ? 'col-span-2 sm:col-span-1' : ''
                  } ${
                    isActive
                      ? section.isDanger
                        ? 'bg-rose-50/90 dark:bg-rose-950/50 border-rose-300 dark:border-rose-700 shadow-xs ring-1 ring-rose-500/30'
                        : 'bg-white dark:bg-slate-900 border-blue-600 dark:border-blue-500 shadow-xs ring-1 ring-blue-500/30'
                      : section.isDanger
                        ? 'bg-slate-100/70 dark:bg-slate-900/40 border-slate-200 dark:border-slate-800 hover:border-rose-300 dark:hover:border-rose-800 hover:bg-rose-50/40 dark:hover:bg-rose-950/20'
                        : 'bg-slate-100/70 dark:bg-slate-900/40 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-white dark:hover:bg-slate-900/80'
                  }`}
                >
                  <div className="flex items-center justify-between w-full">
                    <span
                      className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${
                        isActive
                          ? section.isDanger
                            ? 'bg-rose-200 dark:bg-rose-900 text-rose-800 dark:text-rose-200'
                            : 'bg-blue-100 dark:bg-blue-950 text-blue-800 dark:text-blue-300'
                          : 'bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      #{section.number}
                    </span>
                    <Icon
                      className={`w-4 h-4 shrink-0 transition-colors ${
                        isActive
                          ? section.isDanger
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-blue-600 dark:text-blue-400'
                          : 'text-slate-400 dark:text-slate-500 group-hover:text-slate-600 dark:group-hover:text-slate-300'
                      }`}
                    />
                  </div>

                  <div>
                    <div
                      className={`text-xs font-bold leading-snug ${
                        isActive
                          ? section.isDanger
                            ? 'text-rose-950 dark:text-rose-200'
                            : 'text-slate-900 dark:text-white'
                          : 'text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {section.title}
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400 leading-tight mt-0.5 hidden sm:block truncate">
                      {section.subtitle}
                    </div>
                  </div>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Modal Body */}
        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6 space-y-5 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
          
          {/* TAB 1: LLM Engine & Privacy */}
          {activeTab === 'llm' && (
            <div className="space-y-4">
              <div>
                <label className="text-xs font-bold text-slate-800 dark:text-slate-200 block mb-1">
                  AI Provider & Privacy Model:
                </label>
                <select
                  value={tempLLMConfig.provider}
                  onChange={(e) => {
                    const nextProvider = e.target.value as any;
                    const nextConfig = switchLLMProvider(tempLLMConfig, nextProvider);
                    let nextModel = nextConfig.model;
                    if (nextProvider === 'webgpu') {
                      if (!SAFE_UNRESTRICTED_WEBLM_MODELS.some((m) => m.id === nextModel)) {
                        nextModel = DEFAULT_WEBLM_MODEL;
                      }
                    } else if (nextProvider === 'gemini') {
                      if (!nextModel || nextModel.includes('1.5') || nextModel.includes('3.6') || SAFE_UNRESTRICTED_WEBLM_MODELS.some((m) => m.id === nextModel)) {
                        nextModel = 'gemini-2.5-flash';
                      }
                    } else if (nextProvider === 'ollama') {
                      if (!nextModel || SAFE_UNRESTRICTED_WEBLM_MODELS.some((m) => m.id === nextModel)) {
                        nextModel = 'llama3.2:latest';
                      }
                    }
                    setTempLLMConfig({ ...nextConfig, model: nextModel });
                    setTestResult(null);
                    setWebLlmProgress(null);
                  }}
                  className="w-full p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-sm"
                >
                  <option value="builtin">Built-in Academic Generator (Instant, Free, Zero Setup)</option>
                  <option value="webgpu">WebGPU In-Browser Engine (Private, Zero Install: Apache 2.0 Models)</option>
                  <option value="gemini">Google Gemini API (Gemini 2.5 Flash / Pro: Fast with 1M Context)</option>
                  <option value="ollama">Local Ollama (http://localhost:11434: On-Device Processing)</option>
                  <option value="groq">Groq Cloud (Ultra-Fast: Llama 3.3 70B / 3.1 8B)</option>
                  <option value="openai">OpenAI API (GPT-4o / GPT-4o-mini / o3-mini)</option>
                  <option value="deepseek">DeepSeek API (DeepSeek-V3 / DeepSeek-R1)</option>
                  <option value="openrouter">OpenRouter (Any open source model)</option>
                  <option value="custom">Custom Server Endpoint (LM Studio / vLLM)</option>
                </select>
              </div>

              {/* WebGPU In-Browser Engine Card */}
              {tempLLMConfig.provider === 'webgpu' && (
                <div className="p-4 rounded-xl bg-purple-50/70 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800 space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Sparkles className="w-4 h-4 text-purple-700 dark:text-purple-400" />
                      <span className="text-xs font-bold text-purple-950 dark:text-purple-200 font-serif">
                        Client-Side WebGPU Neural Engine
                      </span>
                    </div>
                    {isWebGPUSupported() ? (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800 flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                        <span>WebGPU Hardware Acceleration Active</span>
                      </span>
                    ) : (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800 flex items-center gap-1">
                        <AlertCircle className="w-3 h-3 text-amber-600" />
                        <span>WebGPU Not Supported in this browser</span>
                      </span>
                    )}
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-800 dark:text-slate-200 block mb-1">
                      Safe and Unrestricted Open Weights (Apache 2.0 License):
                    </label>
                    <select
                      value={SAFE_UNRESTRICTED_WEBLM_MODELS.some((m) => m.id === tempLLMConfig.model) ? tempLLMConfig.model! : DEFAULT_WEBLM_MODEL}
                      onChange={(e) => {
                        setTempLLMConfig({ ...tempLLMConfig, model: e.target.value });
                        setTestResult(null);
                        setWebLlmProgress(null);
                      }}
                      className="w-full p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-purple-200 dark:border-purple-800 text-slate-900 dark:text-white text-xs font-medium cursor-pointer"
                    >
                      {SAFE_UNRESTRICTED_WEBLM_MODELS.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name} ({m.license}, ~{m.sizeMB} MB download) {m.recommended ? '[Recommended]' : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Selected model details card */}
                  {(() => {
                    const sel = SAFE_UNRESTRICTED_WEBLM_MODELS.find((m) => m.id === (tempLLMConfig.model || DEFAULT_WEBLM_MODEL)) || SAFE_UNRESTRICTED_WEBLM_MODELS[0];
                    return (
                      <div className="p-3 rounded-lg bg-white/80 dark:bg-slate-900/80 border border-purple-200/80 dark:border-purple-800/80 text-xs space-y-1.5 font-sans">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-semibold text-slate-700 dark:text-slate-300">
                            License: <span className="text-emerald-700 dark:text-emerald-400 font-bold">{sel.license} (Commercial and academic unrestricted)</span>
                          </span>
                          <span className="text-slate-500 font-mono font-semibold">Download: ~{sel.sizeMB} MB</span>
                        </div>
                        <p className="text-slate-600 dark:text-slate-400 text-[11px] leading-relaxed">
                          {sel.description}
                        </p>
                      </div>
                    );
                  })()}

                  {/* Download / Caching Progress Bar */}
                  {webLlmProgress && (
                    <div className="p-3.5 rounded-lg bg-white dark:bg-slate-900 border border-purple-200 dark:border-purple-800 space-y-2.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-800 dark:text-slate-200 truncate max-w-[80%]">
                          {webLlmProgress.text}
                        </span>
                        <span className="font-mono font-bold text-purple-700 dark:text-purple-400">
                          {Math.round(webLlmProgress.progress * 100)}%
                        </span>
                      </div>
                      <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-2.5 overflow-hidden">
                        <div
                          className="bg-purple-600 dark:bg-purple-500 h-2.5 rounded-full transition-all duration-300"
                          style={{ width: `${Math.round(webLlmProgress.progress * 100)}%` }}
                        />
                      </div>
                      {webLlmProgress.isComplete && (
                        <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                          <span>Cached in browser CacheStorage. Subsequent executions will launch instantly offline.</span>
                        </p>
                      )}
                      {webLlmProgress.error && (
                        <p className="text-[11px] text-rose-600 dark:text-rose-400 font-semibold flex items-center gap-1">
                          <AlertCircle className="w-3.5 h-3.5 text-rose-500" />
                          <span>{webLlmProgress.error}</span>
                        </p>
                      )}
                    </div>
                  )}

                  {/* Action row to preload/cache */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 max-w-sm leading-relaxed">
                      Weights download directly from open model repositories into local browser cache. Zero installation required, executed in local GPU memory.
                    </p>
                    <button
                      type="button"
                      onClick={handlePreloadWebLlm}
                      disabled={isPreloadingWebLlm || !isWebGPUSupported()}
                      className="px-3.5 py-2 rounded-lg bg-purple-700 hover:bg-purple-800 text-white text-xs font-semibold flex items-center gap-2 cursor-pointer shadow-xs disabled:opacity-50 transition"
                    >
                      {isPreloadingWebLlm ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Downloading and Compiling...</span>
                        </>
                      ) : (
                        <>
                          <DownloadCloud className="w-3.5 h-3.5" />
                          <span>
                            {webLlmProgress?.isComplete
                              ? 'Model Ready in VRAM'
                              : 'Pre-load and Cache Model'}
                          </span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}

              {tempLLMConfig.provider === 'ollama' && (
                <div className="p-3.5 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 space-y-2">
                  <label className="text-xs font-bold text-blue-950 dark:text-blue-200 block">
                    Local Ollama Endpoint URL:
                  </label>
                  <input
                    type="text"
                    value={tempLLMConfig.baseUrl || 'http://localhost:11434'}
                    onChange={(e) => setTempLLMConfig({ ...tempLLMConfig, baseUrl: e.target.value })}
                    placeholder="http://localhost:11434"
                    className="w-full p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-sm font-mono"
                  />
                  <p className="text-[11px] text-slate-600 dark:text-slate-400">
                    Executes locally on your CPU/GPU via localhost without routing through external servers. Ensure Ollama is running (<code>ollama serve</code>).
                  </p>
                </div>
              )}

              {tempLLMConfig.provider === 'custom' && (
                <div className="space-y-1">
                  <label htmlFor="custom-ai-endpoint" className="block text-xs font-bold text-slate-800 dark:text-slate-200">Custom chat-completions endpoint</label>
                  <input id="custom-ai-endpoint" type="url" value={tempLLMConfig.baseUrl || ''} onChange={event => setTempLLMConfig({ ...tempLLMConfig, baseUrl: event.target.value })} placeholder="http://localhost:1234/v1/chat/completions" className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-2 text-sm text-slate-900 dark:text-white" />
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Use the full chat-completions URL supplied by your model server. The endpoint must accept browser requests. An API key is optional if the server does not require one.</p>
                </div>
              )}

              {['gemini', 'openai', 'groq', 'openrouter', 'deepseek', 'custom'].includes(tempLLMConfig.provider) && (
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-800 dark:text-slate-200 block">
                    {tempLLMConfig.provider === 'gemini' ? 'Google Gemini API Key' : `${tempLLMConfig.provider.toUpperCase()} API Key${tempLLMConfig.provider === 'custom' ? ' (optional)' : ''}`}:
                  </label>
                  <div className="relative">
                    <Key className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input
                      type="password"
                      value={tempLLMConfig.apiKey || ''}
                      onChange={(e) => setTempLLMConfig({ ...tempLLMConfig, apiKey: e.target.value })}
                      placeholder={tempLLMConfig.provider === 'gemini' ? 'Enter your Google AI Studio / Gemini API Key' : `Enter your ${tempLLMConfig.provider.toUpperCase()} API Key`}
                      className="w-full pl-9 pr-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white font-mono text-xs"
                    />
                  </div>
                  <span className="text-[11px] text-slate-500 block">
                    {tempLLMConfig.provider === 'gemini' 
                      ? 'Get a free API key from aistudio.google.com. ScholarForge defaults to Gemini 2.5 Flash for free-tier compatibility.' 
                      : 'Stored in this browser. Other scripts on this origin can access browser storage; use a restricted key.'}
                  </span>
                </div>
              )}

              {tempLLMConfig.provider !== 'builtin' && tempLLMConfig.provider !== 'webgpu' && (
                <div>
                  <label className="text-xs font-bold text-slate-800 dark:text-slate-200 block mb-1">
                    Model Identifier (Optional):
                  </label>
                  <input
                    type="text"
                    value={tempLLMConfig.model || ''}
                    onChange={(e) => setTempLLMConfig({ ...tempLLMConfig, model: e.target.value })}
                    placeholder={
                      tempLLMConfig.provider === 'gemini' 
                        ? 'gemini-2.5-flash (or gemini-2.5-pro)' 
                        : tempLLMConfig.provider === 'ollama' 
                        ? 'llama3.2:latest (or mistral, qwen2.5)' 
                        : tempLLMConfig.provider === 'openai'
                        ? 'gpt-4o-mini (or gpt-4o, o3-mini)'
                        : tempLLMConfig.provider === 'groq'
                        ? 'llama-3.3-70b-versatile'
                        : tempLLMConfig.provider === 'deepseek'
                        ? 'deepseek-chat (or deepseek-reasoner)'
                        : 'Default provider model'
                    }
                    className="w-full p-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-sm font-mono text-xs"
                  />
                </div>
              )}

              {/* Test Connection Button & Output */}
              <div className="pt-2">
                <button
                  type="button"
                  onClick={handleRunTest}
                  disabled={isTesting}
                  className="px-4 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-blue-900 dark:text-blue-300 text-xs font-semibold flex items-center gap-2 transition border border-slate-300 dark:border-slate-700 cursor-pointer disabled:opacity-50"
                >
                  {isTesting ? <Loader2 className="w-4 h-4 animate-spin text-blue-700" /> : <Layers className="w-4 h-4 text-blue-700" />}
                  <span>{isTesting ? 'Testing Connection...' : 'Test Connection & Detect Models'}</span>
                </button>

                {testResult && (
                  <div
                    className={`mt-3 p-3.5 rounded-xl border text-xs leading-relaxed transition-all ${
                      testResult.success
                        ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                        : 'bg-rose-50 dark:bg-rose-950/50 border-rose-300 dark:border-rose-800 text-rose-900 dark:text-rose-200'
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      {testResult.success ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                      ) : (
                        <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                      )}
                      <div className="flex-1 space-y-1">
                        <div className="font-semibold">
                          {testResult.success ? 'Connection Verified' : 'Connection Failed'}
                        </div>
                        <div className="font-sans text-[11px] opacity-90">{testResult.message}</div>
                        {testResult.availableModels && testResult.availableModels.length > 0 && (
                          <div className="pt-1 text-[11px]">
                            <strong>Detected Models:</strong> {testResult.availableModels.join(', ')}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Privacy Architecture & Data Handling Disclosure */}
              <div className="mt-4 p-4 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 space-y-3 font-sans">
                <div className="flex flex-wrap items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0" />
                  <h4 className="text-xs font-bold text-slate-900 dark:text-white font-serif">
                    Privacy Architecture &amp; Data Handling Disclosure
                  </h4>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[11px]">
                  <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1">
                    <span className="font-bold text-slate-800 dark:text-slate-200">Local-First Storage</span>
                    <p className="text-slate-500 dark:text-slate-400">
                      Projects and source texts are stored in IndexedDB with a browser-storage mirror where space permits. Provider settings remain in browser storage. ScholarForge operates with no central database or document harvesting.
                    </p>
                  </div>
                  <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1">
                    <span className="font-bold text-slate-800 dark:text-slate-200">Direct-to-Endpoint APIs</span>
                    <p className="text-slate-500 dark:text-slate-400">
                      When querying registries (Crossref, OpenAlex) or AI providers (Gemini, OpenAI), requests travel directly from your browser without passing through a proxy.
                    </p>
                  </div>
                  <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1">
                    <span className="font-bold text-slate-800 dark:text-slate-200">On-Device Alternatives</span>
                    <p className="text-slate-500 dark:text-slate-400">
                      Select WebGPU In-Browser or local Ollama for environments requiring model execution on your own machine.
                    </p>
                  </div>
                </div>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 italic pt-1 leading-relaxed border-t border-slate-200/60 dark:border-slate-800">
                  <strong>Notice:</strong> ScholarForge is designed for local client-side productivity. No software can provide absolute air-gap or legal guarantees; users remain responsible for ensuring data inputs comply with institutional governance, HIPAA, and sponsor policies before submitting proprietary or sensitive materials.
                </p>
              </div>
            </div>
          )}

          {/* TAB 2: Quality & Journal Filters */}
          {activeTab === 'quality' && (
            <div className="space-y-4">
              <label className="flex items-start justify-between gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 cursor-pointer">
                <div>
                  <span className="font-bold block text-slate-900 dark:text-slate-100 text-xs">
                    Exclude Preprints & Working Papers (Recommended)
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Filters out non-peer-reviewed repositories (arXiv, bioRxiv, medRxiv, SSRN, Research Square) to ensure cited works are peer-reviewed.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={options.excludePreprints}
                  onChange={(e) => setOptions((prev) => ({ ...prev, excludePreprints: e.target.checked }))}
                  className="rounded border-slate-300 text-blue-800 focus:ring-blue-700 mt-1 cursor-pointer"
                />
              </label>

              <label className="flex items-start justify-between gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 cursor-pointer">
                <div>
                  <span className="font-bold block text-slate-900 dark:text-slate-100 text-xs">
                    Require Verified Permanent DOI
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Only cites works with registered permanent Digital Object Identifiers in Crossref or OpenAlex.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={options.requireDoi}
                  onChange={(e) => setOptions((prev) => ({ ...prev, requireDoi: e.target.checked }))}
                  className="rounded border-slate-300 text-blue-800 focus:ring-blue-700 mt-1 cursor-pointer"
                />
              </label>
            </div>
          )}

          {/* TAB 3: Citation Formatting */}
          {activeTab === 'citation' && (
            <div className="space-y-4">
              <div>
                <label className="text-xs font-bold text-slate-800 dark:text-slate-200 block mb-1">
                  Primary Citation Format:
                </label>
                <select
                  value={options.style}
                  onChange={(e) => setOptions((prev) => ({ ...prev, style: e.target.value as any }))}
                  className="w-full p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-sm"
                >
                  {CITATION_STYLES.map((style) => (
                    <option key={style.id} value={style.id}>
                      {style.name} ({style.category})
                    </option>
                  ))}
                </select>
              </div>

              <label className="flex items-start justify-between gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 cursor-pointer">
                <div>
                  <span className="font-bold block text-slate-900 dark:text-slate-100 text-xs">
                    Include Clickable DOI URLs in Reference List
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Appends direct https://doi.org/... hyperlinks to each bibliographic entry.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={options.includeDoi}
                  onChange={(e) => setOptions((prev) => ({ ...prev, includeDoi: e.target.checked }))}
                  className="rounded border-slate-300 text-blue-800 focus:ring-blue-700 mt-1 cursor-pointer"
                />
              </label>
            </div>
          )}

          {/* TAB 4: Claim Detection */}
          {activeTab === 'claims' && (
            <div className="space-y-4">
              <div>
                <label className="text-xs font-bold text-slate-800 dark:text-slate-200 block mb-1.5">
                  Default Claim Sensitivity:
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setSensitivity('high')}
                    className={`p-3 rounded-xl text-left border transition cursor-pointer ${
                      sensitivity === 'high'
                        ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-700 dark:border-blue-500 ring-1 ring-blue-700/30'
                        : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="text-xs font-bold text-slate-900 dark:text-slate-100">Strict</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">Only cites statements with numbers, stats, and causal metrics.</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSensitivity('moderate')}
                    className={`p-3 rounded-xl text-left border transition cursor-pointer ${
                      sensitivity === 'moderate'
                        ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-700 dark:border-blue-500 ring-1 ring-blue-700/30'
                        : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="text-xs font-bold text-slate-900 dark:text-slate-100">Balanced</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">Detects empirical, scientific, and technical assertions.</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSensitivity('all')}
                    className={`p-3 rounded-xl text-left border transition cursor-pointer ${
                      sensitivity === 'all'
                        ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-700 dark:border-blue-500 ring-1 ring-blue-700/30'
                        : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="text-xs font-bold text-slate-900 dark:text-slate-100">Thorough</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">Hunts citations for almost every factual sentence.</div>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: Workspace Storage & Reset */}
          {activeTab === 'data' && (
            <div className="space-y-5 animate-in fade-in duration-150">
              
              {/* Storage Overview Diagnostics */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider mb-3">
                  <Database className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                  <span>Current Local Storage &amp; Workspace Footprint</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                    <span className="text-[10px] text-slate-500 uppercase block font-semibold">Literature Cart</span>
                    <span className="text-base font-bold text-slate-900 dark:text-white">{cartCount} papers</span>
                  </div>
                  <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                    <span className="text-[10px] text-slate-500 uppercase block font-semibold">Research Binder</span>
                    <span className="text-base font-bold text-slate-900 dark:text-white">{binderCount} items</span>
                  </div>
                  <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                    <span className="text-[10px] text-slate-500 uppercase block font-semibold">AI LLM Provider</span>
                    <span className="text-xs font-bold text-blue-800 dark:text-blue-400 capitalize truncate block mt-0.5">
                      {tempLLMConfig.provider}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                    <span className="text-[10px] text-slate-500 uppercase block font-semibold">API Key Status</span>
                    <span className={`text-xs font-bold block mt-0.5 ${tempLLMConfig.apiKey ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-500'}`}>
                      {tempLLMConfig.apiKey ? 'Configured' : 'None / Default'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Status Alert Banner */}
              {resetStatus && (
                <div className={`p-3.5 rounded-xl border flex items-start gap-2.5 text-xs animate-in fade-in duration-200 ${
                  resetStatus.type === 'success' 
                    ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200' 
                    : 'bg-red-50 dark:bg-red-950/50 border-red-300 dark:border-red-800 text-red-900 dark:text-red-200'
                }`}>
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold">Operation Successful</div>
                    <div className="mt-0.5 leading-relaxed">{resetStatus.message}</div>
                  </div>
                </div>
              )}

              {/* Two Reset Options */}
              <div className="space-y-4">
                
                {/* OPTION 1: Clean All User Data (Keep Settings & API Keys) */}
                <div className="p-4 rounded-xl bg-amber-50/60 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 space-y-3">
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 text-[10px] font-bold rounded-md bg-amber-200 dark:bg-amber-900 text-amber-900 dark:text-amber-200 uppercase tracking-wide">
                          Option 1
                        </span>
                        <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                          Clean All User Data
                        </h4>
                        <span className="px-2 py-0.5 text-[10px] font-semibold rounded-md bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
                          Preserves Settings &amp; API Keys
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        Permanently cleans all research data across the entire suite (draft manuscripts, claim extraction buffers, literature cart items, binder clips, search queries, and tool states).
                        <strong className="text-slate-900 dark:text-slate-200"> Keeps all your saved API keys, provider endpoints, and citation preferences safe</strong> so you can start a fresh research session immediately.
                      </p>
                    </div>

                    {!showConfirmUserData && (
                      <button
                        type="button"
                        onClick={() => { setShowConfirmUserData(true); setShowConfirmFactory(false); }}
                        className="shrink-0 px-3.5 py-2 rounded-xl bg-white hover:bg-amber-100 dark:bg-amber-900/50 dark:hover:bg-amber-800/60 text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-700 text-xs font-bold transition cursor-pointer flex items-center gap-1.5 shadow-xs"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Clean All User Data...</span>
                      </button>
                    )}
                  </div>

                  {/* Inline Confirmation Card for User Data Clean */}
                  {showConfirmUserData && (
                    <div className="p-3.5 rounded-xl bg-amber-100/80 dark:bg-amber-900/40 border border-amber-300 dark:border-amber-700 animate-in fade-in duration-150 space-y-2.5">
                      <div className="flex items-center gap-2 text-xs font-bold text-amber-950 dark:text-amber-200">
                        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                        <span>Confirm: Clean all user research data?</span>
                      </div>
                      <p className="text-[11px] text-amber-900 dark:text-amber-300 leading-relaxed">
                        This will permanently delete all draft texts, cart papers, binder clips, and search results. Saved settings, provider credentials, and API keys will NOT be deleted.
                      </p>
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={handleCleanUserData}
                          className="px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer transition flex items-center gap-1 shadow-xs"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Yes, Clean All User Data</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowConfirmUserData(false)}
                          className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 text-xs font-medium cursor-pointer transition hover:bg-slate-100"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* OPTION 2: Clean Everything (Including Settings Saved) */}
                <div className="p-4 rounded-xl bg-red-50/60 dark:bg-red-950/30 border border-red-200 dark:border-red-900/60 space-y-3">
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 text-[10px] font-bold rounded-md bg-red-200 dark:bg-red-900 text-red-900 dark:text-red-200 uppercase tracking-wide">
                          Option 2
                        </span>
                        <h4 className="text-sm font-bold text-red-950 dark:text-red-300">
                          Clean Everything, Including Settings Saved
                        </h4>
                        <span className="px-2 py-0.5 text-[10px] font-semibold rounded-md bg-rose-200 dark:bg-rose-950 text-rose-900 dark:text-rose-300 border border-rose-300 dark:border-rose-800">
                          Full Factory Reset
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        Full system factory reset. Permanently deletes all user research data <strong className="text-red-950 dark:text-red-200">AND erases all saved provider credentials, API keys, custom endpoints, citation options, and preferences</strong> back to original installation defaults.
                      </p>
                    </div>

                    {!showConfirmFactory && (
                      <button
                        type="button"
                        onClick={() => { setShowConfirmFactory(true); setShowConfirmUserData(false); }}
                        className="shrink-0 px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition cursor-pointer flex items-center gap-1.5 shadow-xs"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Clean Everything...</span>
                      </button>
                    )}
                  </div>

                  {/* Inline Confirmation Card for Factory Reset */}
                  {showConfirmFactory && (
                    <div className="p-3.5 rounded-xl bg-red-100 dark:bg-red-900/40 border border-red-300 dark:border-red-700 animate-in fade-in duration-150 space-y-2.5">
                      <div className="flex items-center gap-2 text-xs font-bold text-red-900 dark:text-red-200">
                        <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                        <span>Are you absolutely certain? This will delete all data AND all stored API keys.</span>
                      </div>
                      <p className="text-[11px] text-red-800 dark:text-red-300 leading-relaxed">
                        You will need to re-enter your API keys and configure your providers again. Everything in browser storage will be wiped.
                      </p>
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={handleCleanEverything}
                          className="px-3.5 py-1.5 rounded-lg bg-red-700 hover:bg-red-800 text-white text-xs font-bold cursor-pointer transition flex items-center gap-1 shadow-xs"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Yes, Clean Everything</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowConfirmFactory(false)}
                          className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 text-xs font-medium cursor-pointer transition hover:bg-slate-100"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}

                </div>

              </div>

            </div>
          )}

        </div>

        {/* Footer */}
        <div className="shrink-0 gap-3 flex-wrap px-4 sm:px-6 py-3.5 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <span className="text-xs text-slate-500 font-sans">
            Settings saved locally in your browser
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-medium cursor-pointer"
            >
              Cancel
            </button>
            <button
              onClick={handleSaveAll}
              className="btn-academic-primary px-5 py-2 rounded-lg text-xs font-semibold cursor-pointer shadow-xs"
            >
              Save Settings
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
