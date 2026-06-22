import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { aiChat, aiExecute } from '../services/api';

// --- Premium SVG Icons ---
const Icons = {
  Wallet: () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 12V7H5a2 2 0 010-4h14v4"/><path d="M3 5v14a2 2 0 002 2h16v-5H5v-2h16V9H5v2"/></svg>,
  Send: () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z"/></svg>,
  Chart: () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 20V10M12 20V4M6 20v-6"/></svg>,
  Swap: () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M16 3h5v5M4 20L9 15M20 3L4 19M15 9l5-5"/></svg>,
  Clock: () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>,
  List: () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg>,
  Sparkle: () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 3v18M3 12h18M6.5 6.5l11 11M6.5 17.5l11-11"/></svg>,
  Check: () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M20 6L9 17l-5-5"/></svg>,
  X: () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M18 6L6 18M6 6l12 12"/></svg>,
  Alert: () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0zM12 9v4M12 17h.01"/></svg>,
};

const SUGGESTIONS = [
  { icon: <Icons.Wallet />, text: "What's my balance?" },
  { icon: <Icons.Send />, text: 'Send 50 USD to john@gmail.com' },
  { icon: <Icons.Chart />, text: 'Sell 200 EUR for USD at 1.08' },
  { icon: <Icons.Swap />, text: 'Convert 100 INR to USD' },
  { icon: <Icons.Clock />, text: 'Buy EUR if USD/EUR drops below 1.05' },
  { icon: <Icons.List />, text: 'Show my last 5 transactions' },
];

export default function CommandBar() {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState([
    {
      role: 'ai',
      text: "Hello! I'm your AI Co-Pilot. I can help you transfer funds, create trades, check balances, and more — all through natural language.\n\nTry saying something like \"Send 50 USD to john@gmail.com\" or \"What's my balance?\""
    }
  ]);
  const [loading, setLoading] = useState(false);
  const [pendingIntents, setPendingIntents] = useState(null);
  const [showSuggestions, setShowSuggestions] = useState(true);
  const chatEndRef = useRef(null);
  const inputRef = useRef(null);
  const initialized = useRef(false);
  const navigate = useNavigate();

  useEffect(() => {
    if (open && !initialized.current) {
      initialized.current = true;
      // Silently fire INIT_DASHBOARD
      const fetchDashboard = async () => {
        try {
          const result = await aiExecute([{ type: 'INIT_DASHBOARD' }]);
          if (result && result.results && result.results.length > 0) {
             setMessages(prev => {
                const newMsgs = [...prev];
                // Replace the default message with the personalized one
                if (newMsgs[0] && newMsgs[0].text.startsWith('Hello!')) {
                  newMsgs[0] = { role: 'ai', text: result.results[0].message };
                }
                return newMsgs;
             });
          }
        } catch(e) {
          // ignore silent fail
        }
      };
      fetchDashboard();
    }
  }, [open]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 200);
  }, [open]);

  // Keyboard shortcut: Ctrl+K to toggle
  useEffect(() => {
    const handler = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        setOpen(prev => !prev);
      }
      if (e.key === 'Escape' && open) setOpen(false);
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [open]);

  const sendMessage = async (msg) => {
    const text = msg || input.trim();
    if (!text || loading) return;
    setInput('');
    setShowSuggestions(false);
    setMessages(prev => [...prev, { role: 'user', text }]);
    setLoading(true);

    try {
      // Build conversation history for the LLM (last 10 messages, skip system/init messages)
      const history = messages
        .filter(m => m.text && !m.text.startsWith('Welcome back!'))
        .slice(-10)
        .map(m => ({
          role: m.role === 'user' ? 'user' : 'assistant',
          content: m.text
        }));
      const res = await aiChat(text, history);

      if (res.intents && res.intents.length > 0) {
        if (res.requiresConfirmation) {
          setPendingIntents(res.intents);
          setMessages(prev => [...prev, {
            role: 'ai',
            text: `${res.message || 'I understood your request.'}\n\nReady to execute. Confirm to proceed or cancel.`,
            isAction: true
          }]);
        } else {
          // Auto-execute: show ONE unified result, skip the intermediate message
          const result = await aiExecute(res.intents);
          for (const r of result.results) {
            let formattedText = r.message;
            if (r.data && r.data.content && Array.isArray(r.data.content)) {
              const items = r.data.content.map(t => {
                // If it's a ledger entry
                if (t.entryType) {
                  const date = new Date(t.createdAt).toLocaleDateString();
                  const sign = t.entryType === 'CREDIT' ? '+' : '-';
                  const currency = t.walletCurrency || t.currency || '';
                  const desc = t.description || 'Transaction';
                  return `- ${date}: ${desc} (${sign}${t.amount}${currency ? ' ' + currency : ''})`;
                }
                // If it's a trade
                if (t.sellCurrency && t.buyCurrency) {
                  return `- Trade #${t.id}: Selling ${t.sellAmount} ${t.sellCurrency} for ${t.buyCurrency} at rate ${t.exchangeRate} (Status: ${t.status || t.state})`;
                }
                return `- ${JSON.stringify(t)}`;
              }).join('\n');
              formattedText += '\n\n' + items;
            } else if (r.data && Array.isArray(r.data)) {
              if (r.intentType !== 'CHECK_BALANCE' && r.intentType !== 'PORTFOLIO_SUMMARY') {
                formattedText += '\n\n' + r.data.map(t => `- ${JSON.stringify(t)}`).join('\n');
              }
            }
            
            if (r.data && r.data.route) {
              navigate(r.data.route);
            }

            setMessages(prev => [...prev, {
              role: 'ai',
              text: formattedText,
              isResult: true,
              success: r.success
            }]);
          }
        }
      } else {
        // No intents — just show the conversational reply
        setMessages(prev => [...prev, { role: 'ai', text: res.message || 'I understood your request.' }]);
      }
    } catch (err) {
      let errorMsg = 'Service unavailable. Make sure all services are running.';
      if (err.message) {
        if (err.message.includes('rate-limited') || err.message.includes('429') || err.message.includes('quota')) {
          errorMsg = 'AI is temporarily rate-limited. Please wait a few seconds and try again.';
        } else if (err.message.includes('Failed to fetch')) {
          errorMsg = 'Cannot reach AI service. Please check that all backend services are running.';
        } else if (err.message.length > 200) {
          const match = err.message.match(/message["\s:]+["']?([^"'\n]{10,100})/i);
          errorMsg = match ? match[1] : err.message.substring(0, 150) + '...';
        } else {
          errorMsg = err.message;
        }
      }
      setMessages(prev => [...prev, { role: 'ai', text: errorMsg, isError: true }]);
    }
    setLoading(false);
  };

  const confirmExecution = async () => {
    if (!pendingIntents) return;
    setLoading(true);
    const intents = pendingIntents;
    setPendingIntents(null);
    try {
      const result = await aiExecute(intents);
      for (const r of result.results) {
        let formattedText = r.message;
        if (r.data && r.data.content && Array.isArray(r.data.content)) {
          const items = r.data.content.map(t => {
            // If it's a ledger entry
            if (t.entryType) {
              const date = new Date(t.createdAt).toLocaleDateString();
              const sign = t.entryType === 'CREDIT' ? '+' : '-';
              const currency = t.walletCurrency || t.currency || '';
              const desc = t.description || 'Transaction';
              return `- ${date}: ${desc} (${sign}${t.amount}${currency ? ' ' + currency : ''})`;
            }
            // If it's a trade
            if (t.sellCurrency && t.buyCurrency) {
              return `- Trade #${t.id}: Selling ${t.sellAmount} ${t.sellCurrency} for ${t.buyCurrency} at rate ${t.exchangeRate} (Status: ${t.status || t.state})`;
            }
            return `- ${JSON.stringify(t)}`;
          }).join('\n');
          formattedText += '\n\n' + items;
        } else if (r.data && Array.isArray(r.data)) {
          if (r.intentType !== 'CHECK_BALANCE' && r.intentType !== 'PORTFOLIO_SUMMARY') {
            formattedText += '\n\n' + r.data.map(t => `- ${JSON.stringify(t)}`).join('\n');
          }
        }

        if (r.data && r.data.route) {
          navigate(r.data.route);
        }

        setMessages(prev => [...prev, {
          role: 'ai',
          text: formattedText,
          isResult: true,
          success: r.success
        }]);
      }
    } catch (err) {
      setMessages(prev => [...prev, { role: 'ai', text: err.message, isError: true }]);
    }
    setLoading(false);
  };

  const cancelExecution = () => {
    setPendingIntents(null);
    setMessages(prev => [...prev, { role: 'ai', text: 'Cancelled execution request.', isResult: true, success: false }]);
  };

  const clearChat = () => {
    setMessages([{ role: 'ai', text: "Chat cleared. How can I help you?" }]);
    setShowSuggestions(true);
    setPendingIntents(null);
  };

  return (
    <>
      {/* Floating Action Button */}
      {!open && (
        <motion.button
          onClick={() => setOpen(true)}
          className="copilot-fab"
          initial={{ scale: 0, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          whileHover={{ scale: 1.08 }}
          whileTap={{ scale: 0.92 }}
          title="AI Co-Pilot (Ctrl+K)"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z" />
          </svg>
          <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.02em' }}>AI</span>
        </motion.button>
      )}

      {/* Chat Panel */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            transition={{ type: 'spring', stiffness: 400, damping: 28 }}
            className="copilot-panel"
          >
            {/* Header with close button */}
            <div className="copilot-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div className="copilot-avatar">
                  <Icons.Sparkle />
                </div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--text-main)' }}>AI Co-Pilot</div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 500 }}>Powered by Groq · <span style={{ color: 'var(--color-mint)' }}>Online</span></div>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <button onClick={clearChat} className="copilot-header-btn" title="Clear chat">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 6h18M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/></svg>
                </button>
                <button onClick={() => setOpen(false)} className="copilot-header-btn copilot-close-btn" title="Close (Esc)">
                  <Icons.X />
                </button>
              </div>
            </div>

            {/* Messages Area */}
            <div className="copilot-messages">
              {messages.map((m, i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i > messages.length - 3 ? 0.05 : 0 }}
                  className={`copilot-msg ${m.role === 'user' ? 'copilot-msg-user' : 'copilot-msg-ai'} ${m.isError ? 'copilot-msg-error' : ''} ${m.isResult && m.success ? 'copilot-msg-success' : ''}`}
                >
                  {m.role === 'ai' && (
                    <div className="copilot-msg-icon" style={{ color: m.isError ? 'var(--color-coral)' : (m.isResult && m.success ? 'var(--color-mint)' : 'var(--text-accent)') }}>
                      {m.isError ? <Icons.Alert /> : m.isResult ? (m.success ? <Icons.Check /> : <Icons.X />) : <Icons.Sparkle />}
                    </div>
                  )}
                  <span style={{ whiteSpace: 'pre-wrap' }}>
                    {m.text.split('**').map((part, j) =>
                      j % 2 === 1 ? <strong key={j} style={{ color: 'var(--text-accent)' }}>{part}</strong> : part
                    )}
                  </span>
                </motion.div>
              ))}

              {/* Action Buttons */}
              {pendingIntents && (
                <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="copilot-actions">
                  <button onClick={confirmExecution} className="copilot-btn copilot-btn-confirm">
                    <Icons.Check />
                    Confirm
                  </button>
                  <button onClick={cancelExecution} className="copilot-btn copilot-btn-cancel">
                    <Icons.X />
                    Cancel
                  </button>
                </motion.div>
              )}

              {/* Typing Indicator */}
              {loading && (
                <div className="copilot-msg copilot-msg-ai">
                  <div className="copilot-msg-icon" style={{ color: 'var(--text-accent)' }}>
                    <Icons.Sparkle />
                  </div>
                  <div className="copilot-typing">
                    <span /><span /><span />
                  </div>
                </div>
              )}

              <div ref={chatEndRef} />
            </div>

            {/* Suggestions */}
            <AnimatePresence>
              {showSuggestions && (
                <motion.div exit={{ height: 0, opacity: 0 }} className="copilot-suggestions">
                  {SUGGESTIONS.map((s, i) => (
                    <motion.button
                      key={i}
                      onClick={() => sendMessage(s.text)}
                      className="copilot-chip"
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.04 }}
                      whileHover={{ scale: 1.03 }}
                      whileTap={{ scale: 0.97 }}
                    >
                      <span style={{ color: 'var(--text-accent)' }}>{s.icon}</span>
                      <span>{s.text}</span>
                    </motion.button>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>

            {/* Input Area */}
            <div className="copilot-input-area">
              <input
                ref={inputRef}
                value={input}
                onChange={e => setInput(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && sendMessage()}
                placeholder="Ask anything... (Ctrl+K)"
                className="copilot-input"
                disabled={loading}
              />
              <motion.button
                onClick={() => sendMessage()}
                disabled={loading || !input.trim()}
                className="copilot-send"
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.9 }}
              >
                <Icons.Send />
              </motion.button>
            </div>

            {/* Keyboard hint */}
            <div className="copilot-footer-hint">
              Press <kbd>Enter</kbd> to send · <kbd>Esc</kbd> to close
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
