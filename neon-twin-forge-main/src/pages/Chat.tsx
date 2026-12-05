import { useState, useRef, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useNavigate } from "react-router-dom";
import {
  Send,
  Mic,
  Search,
  Menu,
  Brain,
  Smile,
  Heart,
  Zap,
  X,
  Plus,
  Trash2
} from "lucide-react";
import { Navbar } from "@/components/layout/Navbar";
import { AnimeButton } from "@/components/ui/anime-button";
import { cn } from "@/lib/utils";
import twinService from "@/services/twinService";
import { toast } from "sonner";
import useSpeechRecognition from "@/hooks/useSpeechRecognition";

// ── Types ────────────────────────────────────────────────────────────────────

interface Message {
  id: string | number;
  text: string;
  sender: "user" | "twin";
  timestamp: Date;
  emotion?: "happy" | "thoughtful" | "excited";
}

interface Session {
  _id: string;        // sessionId
  title: string;      // first user message text
  createdAt: string;
  updatedAt: string;
}

// ── Helpers ──────────────────────────────────────────────────────────────────

const generateSessionId = () =>
  `session_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;

const formatRelativeTime = (date: Date | string) => {
  const d = typeof date === "string" ? new Date(date) : date;
  const diff = Math.floor((Date.now() - d.getTime()) / 1000);
  if (diff < 60) return "Just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  if (diff < 172800) return "Yesterday";
  return `${Math.floor(diff / 86400)}d ago`;
};

const getEmotionIcon = (emotion?: string) => {
  switch (emotion) {
    case "happy":      return <Smile className="w-4 h-4" />;
    case "thoughtful": return <Brain className="w-4 h-4" />;
    case "excited":    return <Zap className="w-4 h-4" />;
    default:           return <Heart className="w-4 h-4" />;
  }
};

// ── Component ─────────────────────────────────────────────────────────────────

export default function Chat() {
  const navigate = useNavigate();

  // active session
  const [sessionId, setSessionId] = useState<string>(generateSessionId);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputValue, setInputValue] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () =>
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });

  useEffect(() => { scrollToBottom(); }, [messages]);

  // ── Auth guard & initial load ──────────────────────────────────────────────

  const fetchSessions = useCallback(async () => {
    try {
      const data = await twinService.getSessions();
      setSessions(data);
    } catch {
      // silently ignore
    }
  }, []);

  const loadSession = useCallback(async (sid: string) => {
    setSessionId(sid);
    setMessages([]);
    try {
      const history = await twinService.getHistory(sid);
      if (history?.length > 0) {
        setMessages(
          history.map((m: any) => ({
            id: m._id,
            text: m.text,
            sender: m.sender,
            timestamp: new Date(m.timestamp),
            emotion: m.emotion,
          }))
        );
      }
    } catch {
      toast.error("Failed to load conversation.");
    }
  }, []);

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token) { navigate("/login"); return; }

    // Load sessions sidebar
    fetchSessions();
  }, [navigate, fetchSessions]);

  // ── Speech ──────────────────────────────────────────────────────────────────

  const { isListening, transcript, startListening, stopListening, resetTranscript, hasRecognitionSupport } =
    useSpeechRecognition();

  useEffect(() => { if (transcript) setInputValue(transcript); }, [transcript]);

  // ── Send message ───────────────────────────────────────────────────────────

  const handleSend = async () => {
    if (!inputValue.trim()) return;

    const userMessage: Message = {
      id: Date.now(),
      text: inputValue,
      sender: "user",
      timestamp: new Date(),
    };

    setMessages((prev) => [...prev, userMessage]);
    setInputValue("");
    resetTranscript();
    setIsTyping(true);

    try {
      const data = await twinService.chat(userMessage.text, sessionId);

      const twinMessage: Message = {
        id: Date.now() + 1,
        text: data.response,
        sender: "twin",
        timestamp: new Date(),
        emotion: data.emotion || "thoughtful",
      };

      setMessages((prev) => [...prev, twinMessage]);

      // Refresh sidebar sessions (new session might appear)
      fetchSessions();
    } catch (error: any) {
      console.error("Chat Error:", error);
      toast.error(error.response?.data?.error || "Failed to reach Digital Twin.");
    } finally {
      setIsTyping(false);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSend(); }
  };

  const toggleListening = () => isListening ? stopListening() : startListening();

  // ── New chat ───────────────────────────────────────────────────────────────

  const handleNewChat = () => {
    setSessionId(generateSessionId());
    setMessages([]);
    setSidebarOpen(false);
  };

  // ── Delete session ─────────────────────────────────────────────────────────

  const handleDeleteSession = async (sid: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!window.confirm("Delete this conversation?")) return;
    try {
      await twinService.clearHistory(sid);
      setSessions((prev) => prev.filter((s) => s._id !== sid));
      if (sid === sessionId) handleNewChat();
      toast.success("Conversation deleted.");
    } catch {
      toast.error("Failed to delete conversation.");
    }
  };

  // ── Filtered sessions for search ───────────────────────────────────────────

  const filteredSessions = searchQuery.trim()
    ? sessions.filter((s) =>
        s.title.toLowerCase().includes(searchQuery.toLowerCase())
      )
    : sessions;

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Navbar />

      <div className="flex-1 flex pt-24">

        {/* ── Sidebar ── */}
        <AnimatePresence>
          {(sidebarOpen || window.innerWidth >= 1024) && (
            <motion.aside
              initial={{ x: -300, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: -300, opacity: 0 }}
              className={cn(
                "w-72 border-r border-border/50 bg-card/30 backdrop-blur-xl flex flex-col py-4 px-2",
                "fixed lg:relative inset-y-0 left-0 z-40 pt-24 lg:pt-4",
                "hidden lg:flex"
              )}
            >
              {/* Mobile close */}
              <div className="flex items-center justify-between mb-2 px-2 lg:hidden">
                <h2 className="font-display font-semibold text-sm">Conversations</h2>
                <button onClick={() => setSidebarOpen(false)}>
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* New Chat */}
              <button
                onClick={handleNewChat}
                className="w-full flex items-center gap-3 px-3 py-2 mb-1 rounded-lg text-sm hover:bg-muted/60 transition-colors"
              >
                <Plus className="w-4 h-4 flex-shrink-0" />
                <span className="font-medium">New chat</span>
              </button>

              {/* Search */}
              <div className="flex items-center gap-2 px-3 py-2 mb-3 rounded-lg hover:bg-muted/40 transition-colors">
                <Search className="w-4 h-4 flex-shrink-0 text-muted-foreground" />
                <input
                  type="text"
                  placeholder="Search chats"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="bg-transparent outline-none w-full text-sm placeholder:text-muted-foreground"
                />
              </div>

              {/* Sessions list */}
              <div className="flex-1 overflow-y-auto space-y-0.5">
                {sessions.length === 0 ? (
                  <p className="text-xs text-muted-foreground px-3 py-4 text-center">
                    No conversations yet.
                  </p>
                ) : (
                  <>
                    <p className="text-[10px] font-semibold text-muted-foreground px-3 mb-1 uppercase tracking-widest">
                      Recents
                    </p>
                    {filteredSessions.length === 0 ? (
                      <p className="text-xs text-muted-foreground px-3 py-2">
                        No results found.
                      </p>
                    ) : (
                      filteredSessions.map((session) => (
                        <motion.div
                          key={session._id}
                          onClick={() => loadSession(session._id)}
                          className={cn(
                            "group w-full flex items-center justify-between px-3 py-2 rounded-lg cursor-pointer transition-colors",
                            session._id === sessionId
                              ? "bg-primary/20 text-foreground"
                              : "hover:bg-muted/60 text-foreground/80"
                          )}
                          whileHover={{ x: 2 }}
                          transition={{ type: "spring", stiffness: 400, damping: 30 }}
                        >
                          <p className="text-sm truncate flex-1 pr-2">{session.title}</p>
                          <button
                            onClick={(e) => handleDeleteSession(session._id, e)}
                            className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive transition-opacity"
                            title="Delete conversation"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </motion.div>
                      ))
                    )}
                  </>
                )}
              </div>
            </motion.aside>
          )}
        </AnimatePresence>

        {/* ── Chat Area ── */}
        <div className="flex-1 flex flex-col max-h-[calc(100vh-6rem)]">

          {/* Chat Header */}
          <div className="p-4 border-b border-border/50 bg-card/30 backdrop-blur-xl">
            <div className="flex items-center gap-4">
              <button className="lg:hidden" onClick={() => setSidebarOpen(true)}>
                <Menu className="w-5 h-5" />
              </button>
              <motion.div
                className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary/30 to-secondary/30 flex items-center justify-center"
                animate={{
                  boxShadow: [
                    "0 0 10px hsl(var(--primary) / 0.3)",
                    "0 0 20px hsl(var(--primary) / 0.5)",
                    "0 0 10px hsl(var(--primary) / 0.3)",
                  ],
                }}
                transition={{ duration: 2, repeat: Infinity }}
              >
                <Brain className="w-5 h-5 text-primary" />
              </motion.div>
              <div>
                <h2 className="font-display font-semibold">Your Digital Twin</h2>
                <p className="text-xs text-muted-foreground">
                  {isTyping ? "Thinking..." : "Online • Active Now"}
                </p>
              </div>
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4 scrollbar-anime">

            {messages.length === 0 && !isTyping && (
              <div className="flex flex-col items-center justify-center h-full gap-4 text-center opacity-50">
                <Brain className="w-12 h-12 text-primary/40" />
                <p className="text-sm text-muted-foreground">
                  Start the conversation — your Digital Twin is listening.
                </p>
              </div>
            )}

            {messages.map((message, index) => (
              <motion.div
                key={message.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.03 }}
                className={cn(
                  "flex",
                  message.sender === "user" ? "justify-end" : "justify-start"
                )}
              >
                <div
                  className={cn(
                    "max-w-[80%] md:max-w-[60%]",
                    message.sender === "user" ? "chat-bubble-user" : "chat-bubble-ai"
                  )}
                >
                  <div className="chat-bubble">
                    {message.sender === "twin" && message.emotion && (
                      <div className="flex items-center gap-2 mb-2 text-xs text-muted-foreground">
                        {getEmotionIcon(message.emotion)}
                        <span className="capitalize">{message.emotion}</span>
                      </div>
                    )}
                    <p className="text-sm leading-relaxed">{message.text}</p>
                    <p className="text-xs text-muted-foreground mt-2">
                      {message.timestamp.toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </p>
                  </div>
                </div>
              </motion.div>
            ))}

            {isTyping && (
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex justify-start"
              >
                <div className="chat-bubble chat-bubble-ai px-4 py-3">
                  <div className="flex gap-1.5 items-center h-4">
                    {[0, 1, 2].map((i) => (
                      <motion.div
                        key={i}
                        className="w-2 h-2 rounded-full bg-primary/60"
                        animate={{ y: [0, -6, 0] }}
                        transition={{ duration: 0.8, repeat: Infinity, delay: i * 0.15, ease: "easeInOut" }}
                      />
                    ))}
                  </div>
                </div>
              </motion.div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Input */}
          <div className="p-4 border-t border-border/50 bg-card/30 backdrop-blur-xl">
            <div className="flex items-center gap-2">
              <div className="flex-1 relative">
                <input
                  type="text"
                  placeholder={isListening ? "Listening..." : "Type your message..."}
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  onKeyPress={handleKeyPress}
                  className={cn(
                    "w-full px-4 py-3 rounded-xl bg-input/50 border border-border/50 focus:outline-none focus:border-primary transition-colors",
                    isListening && "border-primary ring-2 ring-primary/20"
                  )}
                />
              </div>

              {hasRecognitionSupport ? (
                <AnimeButton
                  variant={isListening ? "neon" : "ghost"}
                  size="icon"
                  className={cn("rounded-xl", isListening && "animate-pulse")}
                  onClick={toggleListening}
                  title="Voice Input"
                >
                  <Mic className={cn("w-5 h-5", isListening && "text-black")} />
                </AnimeButton>
              ) : (
                <AnimeButton variant="ghost" size="icon" className="rounded-xl opacity-50 cursor-not-allowed">
                  <Mic className="w-5 h-5" />
                </AnimeButton>
              )}

              <AnimeButton
                variant="neon"
                size="icon"
                onClick={handleSend}
                disabled={!inputValue.trim()}
                className="rounded-xl"
              >
                <Send className="w-5 h-5" />
              </AnimeButton>
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}
