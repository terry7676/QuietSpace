import React, { useEffect, useRef, useState } from 'react';
import {
  Globe,
  MapPin,
  MessageSquareText,
  RotateCcw,
  Send,
  Sparkles,
  Zap,
} from 'lucide-react';
import { ChatGroundingMode, ChatMessage, Place, UserLocation } from '../types';
import { sendConciergeChat } from '../services/geminiApi';
import { GroundingSources } from './GroundingSources';
import { MarkdownText } from './MarkdownText';

interface ConciergeChatProps {
  messages: ChatMessage[];
  onMessagesChange: React.Dispatch<React.SetStateAction<ChatMessage[]>>;
  groundingMode: ChatGroundingMode;
  onGroundingModeChange: (mode: ChatGroundingMode) => void;
  preferences: string[];
  savedPlaces: Place[];
  selectedPlace?: Place;
  userLocation?: UserLocation;
  pendingPrompt?: string | null;
  onConsumePendingPrompt?: () => void;
}

const MODE_OPTIONS: {
  id: ChatGroundingMode;
  label: string;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    id: 'auto',
    label: 'Auto',
    hint: 'Smart Maps + Search routing',
    icon: Sparkles,
  },
  {
    id: 'maps',
    label: 'Maps',
    hint: 'Live nearby places & reviews',
    icon: MapPin,
  },
  {
    id: 'search',
    label: 'Web Search',
    hint: 'Live hours, events & web updates',
    icon: Globe,
  },
  {
    id: 'fast',
    label: 'Fast',
    hint: 'Quick focus coaching',
    icon: Zap,
  },
];

const STARTER_PROMPTS: {
  label: string;
  mode: ChatGroundingMode;
  prompt: string;
}[] = [
  {
    label: 'Quiet cafés open late nearby',
    mode: 'maps',
    prompt: 'Find quiet coffee shops or study spots open late near me with seating and Wi-Fi.',
  },
  {
    label: 'Check local events causing noise',
    mode: 'search',
    prompt: 'Are there any major downtown events, street closures, or festivals today that might make cafés noisy?',
  },
  {
    label: 'Match my focus preferences',
    mode: 'auto',
    prompt: 'Recommend the best type of quiet workspace for my focus preferences right now.',
  },
  {
    label: '90-min deep work plan',
    mode: 'fast',
    prompt: 'Give me a crisp 90-minute deep work sprint structure for studying at a quiet library.',
  },
];

export const ConciergeChat: React.FC<ConciergeChatProps> = ({
  messages,
  onMessagesChange,
  groundingMode,
  onGroundingModeChange,
  preferences,
  savedPlaces,
  selectedPlace,
  userLocation,
  pendingPrompt,
  onConsumePendingPrompt,
}) => {
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const threadEndRef = useRef<HTMLDivElement | null>(null);
  const lastConsumedPromptRef = useRef<string | null>(null);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isSending]);

  const submitMessage = async (textToSend: string, modeOverride?: ChatGroundingMode) => {
    const trimmed = textToSend.trim();
    if (!trimmed || isSending) return;

    const activeMode = modeOverride ?? groundingMode;
    if (modeOverride) {
      onGroundingModeChange(modeOverride);
    }

    const userMsg: ChatMessage = {
      id: `msg-user-${Date.now()}`,
      role: 'user',
      text: trimmed,
      createdAt: new Date().toISOString(),
    };

    const nextHistory = [...messages, userMsg];
    onMessagesChange(nextHistory);
    setInput('');
    setIsSending(true);

    try {
      const apiMessages = nextHistory
        .filter((m) => !m.error)
        .slice(-14)
        .map((m) => ({
          role: m.role,
          text: m.text,
        }));

      const reply = await sendConciergeChat({
        messages: apiMessages,
        groundingMode: activeMode,
        preferences,
        savedPlaceNames: savedPlaces.map((p) => p.name),
        selectedPlaceName: selectedPlace?.name,
        location: userLocation
          ? { latitude: userLocation.lat, longitude: userLocation.lng }
          : undefined,
      });

      const assistantMsg: ChatMessage = {
        id: `msg-model-${Date.now()}`,
        role: 'model',
        text: reply.text,
        createdAt: new Date().toISOString(),
        modelUsed: reply.modelUsed,
        toolUsed: reply.toolUsed,
        webSources: reply.webSources,
        mapSources: reply.mapSources,
      };

      onMessagesChange((prev) => [...prev, assistantMsg]);
    } catch (err) {
      const errorMsg: ChatMessage = {
        id: `msg-err-${Date.now()}`,
        role: 'model',
        text:
          err instanceof Error
            ? err.message
            : 'Unable to reach Focus Concierge right now. Please try again.',
        createdAt: new Date().toISOString(),
        error: true,
      };
      onMessagesChange((prev) => [...prev, errorMsg]);
    } finally {
      setIsSending(false);
    }
  };

  useEffect(() => {
    if (pendingPrompt && pendingPrompt !== lastConsumedPromptRef.current) {
      lastConsumedPromptRef.current = pendingPrompt;
      onConsumePendingPrompt?.();
      void submitMessage(pendingPrompt);
    }
  }, [pendingPrompt]);

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    void submitMessage(input);
  };

  const activeModeMeta = MODE_OPTIONS.find((m) => m.id === groundingMode) ?? MODE_OPTIONS[0];

  return (
    <div className="mx-auto flex h-[calc(100vh-7.5rem)] lg:h-screen w-full max-w-5xl flex-col px-4 pb-4 pt-5 sm:px-6 lg:px-8 lg:py-7">
      {/* Header */}
      <header className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#F5F8FC] sm:text-3xl">
            Focus Concierge
          </h1>
          <p className="mt-1 text-sm text-[#AAB6C4]">
            Multi-turn study &amp; workspace advisor with live Google Maps and Search grounding
          </p>
        </div>

        {messages.length > 0 && (
          <button
            type="button"
            onClick={() => {
              onMessagesChange([]);
              lastConsumedPromptRef.current = null;
            }}
            className="inline-flex min-h-[40px] self-start items-center gap-1.5 rounded-xl border border-[#3A4653] bg-[#151A21] px-3.5 py-2 text-xs font-medium text-[#AAB6C4] transition-colors hover:border-[#49B8FF]/60 hover:text-[#F5F8FC] sm:self-auto whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>New thread</span>
          </button>
        )}
      </header>

      {/* Mode Selector Bar */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Concierge grounding mode"
          className="inline-flex flex-wrap items-center gap-1 rounded-2xl border border-[#3A4653] bg-[#151A21] p-1"
        >
          {MODE_OPTIONS.map((option) => {
            const Icon = option.icon;
            const active = groundingMode === option.id;
            return (
              <button
                key={option.id}
                type="button"
                aria-pressed={active}
                onClick={() => onGroundingModeChange(option.id)}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition-all whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#1683FF] text-[#F5F8FC] shadow-[0_0_16px_-4px_rgba(22,131,255,0.65)]'
                    : 'text-[#AAB6C4] hover:bg-[#252C35]/70 hover:text-[#F5F8FC]'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{option.label}</span>
              </button>
            );
          })}
        </div>

        <p className="text-xs text-[#AAB6C4]">{activeModeMeta.hint}</p>
      </div>

      {/* Scrollable Conversation Thread */}
      <div className="chrome-surface flex min-h-0 flex-1 flex-col overflow-hidden rounded-3xl">
        <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
          {messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center py-6 text-center">
              <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-[#49B8FF]/40 bg-[#1683FF]/15 text-[#49B8FF] shadow-[0_0_24px_-6px_rgba(22,131,255,0.65)]">
                <MessageSquareText className="h-6 w-6" aria-hidden="true" />
              </div>
              <h2 className="font-display text-xl font-semibold text-[#F5F8FC]">
                Ask about quiet spots, live hours, or local buzz
              </h2>
              <p className="mt-2 max-w-md text-sm text-[#AAB6C4]">
                I remember your focus preferences and conversation context, and can verify real
                places on Google Maps or live conditions on Google Search.
              </p>

              <div className="mt-6 grid w-full max-w-2xl grid-cols-1 gap-2.5 sm:grid-cols-2">
                {STARTER_PROMPTS.map((starter) => (
                  <button
                    key={starter.label}
                    type="button"
                    onClick={() => void submitMessage(starter.prompt, starter.mode)}
                    className="flex min-h-[52px] flex-col items-start justify-center rounded-2xl border border-[#3A4653] bg-[#0B0D10]/70 px-4 py-3 text-left transition-colors hover:border-[#49B8FF]/70 hover:bg-[#151A21]"
                  >
                    <span className="text-xs font-semibold text-[#F5F8FC]">{starter.label}</span>
                    <span className="mt-0.5 text-[11px] text-[#49B8FF]">
                      {starter.mode === 'maps'
                        ? 'Uses Google Maps'
                        : starter.mode === 'search'
                        ? 'Uses Google Search'
                        : starter.mode === 'fast'
                        ? 'Fast response'
                        : 'Smart grounding'}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[90%] sm:max-w-[82%] rounded-2xl px-4 py-3.5 ${
                      isUser
                        ? 'border border-[#49B8FF]/50 bg-[#1683FF]/20 text-[#F5F8FC]'
                        : msg.error
                        ? 'border border-[#FF5C64]/50 bg-[#FF5C64]/10 text-[#F5F8FC]'
                        : 'border border-[#3A4653]/80 bg-[#0B0D10]/75 text-[#F5F8FC]'
                    }`}
                  >
                    {!isUser && !msg.error && (
                      <div className="mb-2 flex flex-wrap items-center gap-2 text-[11px] text-[#AAB6C4]">
                        <span className="font-semibold text-[#49B8FF]">Focus Concierge</span>
                        {msg.toolUsed === 'googleMaps' && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-[#31D6C1]/40 bg-[#31D6C1]/10 px-1.5 py-0.5 text-[10px] font-medium text-[#31D6C1]">
                            <MapPin className="h-2.5 w-2.5" aria-hidden="true" />
                            Maps Grounded
                          </span>
                        )}
                        {msg.toolUsed === 'googleSearch' && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-[#49B8FF]/40 bg-[#1683FF]/15 px-1.5 py-0.5 text-[10px] font-medium text-[#49B8FF]">
                            <Globe className="h-2.5 w-2.5" aria-hidden="true" />
                            Search Grounded
                          </span>
                        )}
                        {msg.modelUsed && (
                          <span className="font-mono text-[10px] text-[#AAB6C4]/80">
                            {msg.modelUsed}
                          </span>
                        )}
                      </div>
                    )}

                    {isUser ? (
                      <p className="text-sm leading-relaxed text-[#F5F8FC]">{msg.text}</p>
                    ) : msg.error ? (
                      <p className="text-sm leading-relaxed text-[#FF5C64]">{msg.text}</p>
                    ) : (
                      <>
                        <MarkdownText content={msg.text} />
                        <GroundingSources
                          mapSources={msg.mapSources}
                          webSources={msg.webSources}
                        />
                      </>
                    )}
                  </div>
                </div>
              );
            })
          )}

          {isSending && (
            <div className="flex justify-start">
              <div className="inline-flex items-center gap-2.5 rounded-2xl border border-[#3A4653]/80 bg-[#0B0D10]/75 px-4 py-3 text-xs text-[#AAB6C4]">
                <span className="flex gap-1">
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#49B8FF]" />
                  <span
                    className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#49B8FF]"
                    style={{ animationDelay: '120ms' }}
                  />
                  <span
                    className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#49B8FF]"
                    style={{ animationDelay: '240ms' }}
                  />
                </span>
                <span>Checking live focus conditions...</span>
              </div>
            </div>
          )}

          <div ref={threadEndRef} />
        </div>

        {/* Message Composer */}
        <form
          onSubmit={handleSubmitForm}
          className="border-t border-[#3A4653]/70 bg-[#0E1218]/90 p-3 sm:p-4"
        >
          <div className="flex items-center gap-2.5">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask for quiet cafés nearby, live hours, or focus advice..."
              aria-label="Message Focus Concierge"
              disabled={isSending}
              className="h-12 flex-1 rounded-2xl border border-[#3A4653] bg-[#151A21] px-4 text-sm text-[#F5F8FC] placeholder:text-[#AAB6C4]/70 focus:border-[#49B8FF] focus:outline-none disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={isSending || !input.trim()}
              aria-label="Send message"
              className="electric-cta inline-flex h-12 min-w-[48px] items-center justify-center gap-2 rounded-2xl px-4 text-sm font-semibold text-[#F5F8FC] transition-transform active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Send</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
