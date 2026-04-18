'use client';

import { useState, useRef, useEffect, useCallback } from 'react';

interface Message {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: string;
}

interface StreamState {
  status: 'idle' | 'connecting' | 'streaming' | 'error';
  currentPartial: string;
  thinking: string;
  taskId?: string;
  intent?: string;
}

interface ChatStreamEvent {
  start?: { taskId: string; sessionId: string };
  session?: { conversationId: string };
  user_message?: { content: string };
  thinking?: { message: string };
  intent?: { intent: string; confidence: number };
  ai_start?: { message: string };
  ai_token?: { token: string; partial: string };
  ai_complete?: { fullMessage: string; taskId: string; intent: string; agentType: string };
  end?: {};
  error?: { message: string };
}

export function StreamingChat() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [sessionId, setSessionId] = useState('');
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setSessionId(`sess_${Math.random().toString(36).substring(7)}`);
    setMounted(true);
  }, []);
  const [streamState, setStreamState] = useState<StreamState>({
    status: 'idle',
    currentPartial: '',
    thinking: '',
  });
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const eventSourceRef = useRef<EventSource | null>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, streamState.currentPartial]);

  const handleSubmit = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || streamState.status === 'streaming') return;

    const userMessage: Message = {
      id: `msg_${Date.now()}`,
      role: 'user',
      content: input.trim(),
      timestamp: new Date().toLocaleTimeString(),
    };

    setMessages(prev => [...prev, userMessage]);
    setInput('');
    setStreamState({ status: 'connecting', currentPartial: '', thinking: '正在连接...' });

    // 创建 SSE 连接
    const response = await fetch('/api/chat/stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ sessionId, content: input.trim() }),
    });

    if (!response.ok) {
      setStreamState({ status: 'error', currentPartial: '', thinking: '连接失败' });
      return;
    }

    setStreamState({ status: 'streaming', currentPartial: '', thinking: '' });

    const reader = response.body?.getReader();
    const decoder = new TextDecoder();

    if (!reader) {
      setStreamState({ status: 'error', currentPartial: '', thinking: '无法读取响应' });
      return;
    }

    let buffer = '';
    let currentEventType = '';

    const processStream = async () => {
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() ?? '';

          for (const line of lines) {
            if (line.startsWith('event: ')) {
              currentEventType = line.substring(7).trim();
              continue;
            }
            if (line.startsWith('data: ')) {
              const data = line.substring(6);
              try {
                const eventData = JSON.parse(data);
                handleStreamEvent(currentEventType, eventData);
                currentEventType = ''; // 重置
              } catch (e) {
                console.error('Failed to parse event:', e);
              }
            }
          }
        }
      } catch (e) {
        console.error('Stream error:', e);
        setStreamState(prev => ({ ...prev, status: 'error', thinking: '流读取错误' }));
      }
    };

    processStream();
  }, [input, sessionId, streamState.status]);

  const handleStreamEvent = (eventType: string, data: any) => {
    switch (eventType) {
      case 'start':
        if (data.taskId) {
          setStreamState(prev => ({ ...prev, taskId: data.taskId }));
        }
        break;

      case 'session':
        if (data.conversationId) {
          setStreamState(prev => ({ ...prev, taskId: data.conversationId }));
        }
        break;

      case 'thinking':
        if (data.message) {
          setStreamState(prev => ({ ...prev, thinking: data.message }));
        }
        break;

      case 'intent':
        if (data.intent) {
          setStreamState(prev => ({ ...prev, intent: data.intent }));
        }
        break;

      case 'ai_start':
        if (data.message) {
          setStreamState(prev => ({ ...prev, currentPartial: data.message, status: 'streaming' }));
        }
        break;

      case 'ai_token':
        if (data.partial) {
          setStreamState(prev => ({ ...prev, currentPartial: data.partial }));
        }
        break;

      case 'ai_complete':
        if (data.fullMessage) {
          const assistantMessage: Message = {
            id: `msg_${Date.now()}`,
            role: 'assistant',
            content: data.fullMessage,
            timestamp: new Date().toLocaleTimeString(),
          };
          setMessages(prev => [...prev, assistantMessage]);
          setStreamState({ status: 'idle', currentPartial: '', thinking: '' });
        }
        break;

      case 'error':
        setStreamState(prev => ({
          ...prev,
          status: 'error',
          thinking: `错误: ${data.message || '未知错误'}`,
        }));
        break;

      case 'end':
        setStreamState({ status: 'idle', currentPartial: '', thinking: '' });
        break;

      default:
        console.log('Unknown event type:', eventType, data);
    }
  };

  return (
    <div className="flex flex-col h-screen max-w-4xl mx-auto p-4">
      {/* Header */}
      <div className="flex items-center justify-between mb-4 pb-4 border-b">
        <h1 className="text-2xl font-bold">智能办公助手</h1>
        <span className="text-sm text-gray-500">会话: {sessionId}</span>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto space-y-4 mb-4">
        {messages.length === 0 && streamState.status === 'idle' && (
          <div className="text-center text-gray-400 mt-20">
            <p className="text-lg">👋 您好，有什么可以帮您的？</p>
            <p className="text-sm mt-2">试试发送：</p>
            <ul className="text-sm mt-1 space-y-1">
              <li>• "查一下华东区Q1销售额"</li>
              <li>• "明天下午3点开会"</li>
              <li>• "帮我创建周报"</li>
            </ul>
          </div>
        )}

        {messages.map(msg => (
          <div
            key={msg.id}
            className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={`max-w-[70%] rounded-lg px-4 py-2 ${
                msg.role === 'user'
                  ? 'bg-blue-500 text-white'
                  : 'bg-gray-100 text-gray-800'
              }`}
            >
              <p className="whitespace-pre-wrap">{msg.content}</p>
              <span className="text-xs opacity-70 mt-1 block">
                {msg.timestamp}
              </span>
            </div>
          </div>
        ))}

        {/* Streaming partial output */}
        {streamState.status === 'streaming' && streamState.currentPartial && (
          <div className="flex justify-start">
            <div className="max-w-[70%] rounded-lg px-4 py-2 bg-gray-100 text-gray-800">
              <p className="whitespace-pre-wrap">
                {streamState.currentPartial}
                <span className="animate-pulse">|</span>
              </p>
            </div>
          </div>
        )}

        {/* Thinking indicator */}
        {streamState.thinking && !streamState.currentPartial && (
          <div className="flex justify-start">
            <div className="max-w-[70%] rounded-lg px-4 py-2 bg-gray-100 text-gray-600">
              <p className="text-sm">
                {streamState.thinking}
                <span className="animate-bounce">...</span>
              </p>
            </div>
          </div>
        )}

        {/* Error state */}
        {streamState.status === 'error' && (
          <div className="flex justify-start">
            <div className="max-w-[70%] rounded-lg px-4 py-2 bg-red-100 text-red-800">
              <p>{streamState.thinking}</p>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <form onSubmit={handleSubmit} className="flex gap-2">
        <input
          type="text"
          value={input}
          onChange={e => setInput(e.target.value)}
          placeholder="输入您的问题..."
          className="flex-1 px-4 py-3 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          disabled={streamState.status === 'streaming'}
        />
        <button
          type="submit"
          disabled={!input.trim() || streamState.status === 'streaming'}
          className="px-6 py-3 bg-blue-500 text-white rounded-lg hover:bg-blue-600 disabled:opacity-50 disabled:cursor-not-allowed transition"
        >
          {streamState.status === 'streaming' ? '发送中...' : '发送'}
        </button>
      </form>
    </div>
  );
}
