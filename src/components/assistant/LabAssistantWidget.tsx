import React, { useEffect, useRef, useState } from 'react';
import { Bot, MessageCircle, Send, Sparkles, Trash2, X } from 'lucide-react';
import {
  askLabAssistant,
  QUICK_PROMPTS_BY_TOOL,
  TOOL_DISPLAY_NAMES,
} from './assistantKnowledge';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

interface LabAssistantWidgetProps {
  currentToolId: string | null;
}

function renderFormattedText(text: string) {
  return text.split('\n').map((line, lineIdx) => {
    const parts = line.split(/(\*\*[^*]+\*\*)/g);
    return (
      <p key={lineIdx} className={lineIdx > 0 ? 'mt-1.5' : ''}>
        {parts.map((part, idx) =>
          part.startsWith('**') && part.endsWith('**') ? (
            <strong key={idx} className="font-semibold text-slate-900">
              {part.slice(2, -2)}
            </strong>
          ) : (
            <span key={idx}>{part}</span>
          )
        )}
      </p>
    );
  });
}

export const LabAssistantWidget: React.FC<LabAssistantWidgetProps> = ({
  currentToolId,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: '嗨！我是**實驗室小助手**。你可以點選下方的快速提問，或直接打字問我任何工具的操作方式與品管規則喔！',
    },
  ]);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const activeTool = currentToolId || 'home';
  const toolName = TOOL_DISPLAY_NAMES[activeTool] || '工具箱';
  const quickPrompts =
    QUICK_PROMPTS_BY_TOOL[activeTool] || QUICK_PROMPTS_BY_TOOL.home;

  useEffect(() => {
    if (isOpen && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isOpen]);

  const handleSend = (questionText?: string) => {
    const text = (questionText ?? input).trim();
    if (!text) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text,
    };
    const replyText = askLabAssistant(text, currentToolId);
    const botMsg: ChatMessage = {
      id: `a-${Date.now() + 1}`,
      role: 'assistant',
      text: replyText,
    };

    setMessages(prev => [...prev, userMsg, botMsg]);
    if (!questionText) setInput('');
  };

  const handleClear = () => {
    setMessages([
      {
        id: `welcome-${Date.now()}`,
        role: 'assistant',
        text: `已清除對話！目前你在「**${toolName}**」，有什麼我可以幫你的嗎？`,
      },
    ]);
  };

  return (
    <div className="fixed bottom-5 right-5 z-40">
      {isOpen ? (
        <div className="w-[calc(100vw-2.5rem)] sm:w-[380px] h-[520px] max-h-[80vh] bg-white rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
          {/* Header */}
          <div className="bg-gradient-to-r from-teal-700 to-emerald-600 text-white px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-white/20 flex items-center justify-center">
                <Bot className="w-4 h-4" />
              </div>
              <div>
                <p className="text-sm font-bold leading-tight">實驗室小助手</p>
                <p className="text-[11px] text-teal-100">目前頁面：{toolName}</p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleClear}
                title="清除對話"
                className="p-1.5 rounded-lg hover:bg-white/20 transition"
              >
                <Trash2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                title="關閉小助手"
                className="p-1.5 rounded-lg hover:bg-white/20 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Messages */}
          <div
            ref={scrollRef}
            className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-slate-50"
          >
            {messages.map(msg => (
              <div
                key={msg.id}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed shadow-sm ${
                    msg.role === 'user'
                      ? 'bg-teal-600 text-white rounded-br-sm'
                      : 'bg-white border border-slate-200 text-slate-700 rounded-bl-sm'
                  }`}
                >
                  {msg.role === 'user' ? msg.text : renderFormattedText(msg.text)}
                </div>
              </div>
            ))}
          </div>

          {/* Quick Prompts */}
          <div className="px-3 py-2 bg-white border-t border-slate-100 flex flex-wrap gap-1.5">
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-teal-700 w-full">
              <Sparkles className="w-3 h-3" />
              一鍵快速提問：
            </span>
            {quickPrompts.map(prompt => (
              <button
                key={prompt}
                type="button"
                onClick={() => handleSend(prompt)}
                className="px-2.5 py-1 rounded-full bg-teal-50 hover:bg-teal-100 text-teal-800 text-[11px] font-medium border border-teal-200 transition"
              >
                {prompt}
              </button>
            ))}
          </div>

          {/* Input */}
          <form
            onSubmit={e => {
              e.preventDefault();
              handleSend();
            }}
            className="p-2.5 bg-white border-t border-slate-200 flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={e => setInput(e.target.value)}
              placeholder="輸入問題，例如：ND 怎麼算？"
              className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
            <button
              type="submit"
              disabled={!input.trim()}
              aria-label="送出問題"
              className="p-2 rounded-xl bg-teal-600 text-white hover:bg-teal-700 disabled:opacity-40 transition"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-3 rounded-full bg-teal-600 hover:bg-teal-700 text-white font-semibold text-sm shadow-lg shadow-teal-600/30 transition-transform hover:scale-105"
        >
          <MessageCircle className="w-5 h-5" />
          <span>實驗室小助手</span>
        </button>
      )}
    </div>
  );
};
