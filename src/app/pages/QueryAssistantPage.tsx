import { FormEvent, useState } from "react";
import { motion } from "motion/react";
import { Send, Bot, User, Sparkles, FileText } from "lucide-react";
import { backendFetch } from "@/lib/apiClient";

interface Message {
  role: "user" | "assistant";
  content: string;
  sources?: string[];
}

interface DocumentRecord {
  id: string;
  title: string | null;
  content: string | null;
  source_url: string | null;
}

export default function QueryAssistantPage() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);

  const fetchAssistantResponse = async (query: string): Promise<Message> => {
    try {
      const response = await backendFetch(`/documents/search?q=${encodeURIComponent(query)}`);
      const data: DocumentRecord[] = response.documents ?? [];

      if (!data || data.length === 0) {
        return {
          role: "assistant",
          content:
            "No matching documents were found. Add documents to the `documents` table and try again.",
        };
      }

      const formattedSources = data.map((doc) => doc.source_url ?? doc.title ?? "Unknown source");
      const summaryText = data
        .map((doc, index) => {
          const title = doc.title ?? "Untitled document";
          const snippet = doc.content ? `${doc.content.slice(0, 120)}...` : "No summary available.";
          return `${index + 1}. ${title}\n${snippet}`;
        })
        .join("\n\n");

      return {
        role: "assistant",
        content: `I found ${data.length} related document(s):\n\n${summaryText}`,
        sources: formattedSources,
      };
    } catch (error: any) {
      return {
        role: "assistant",
        content:
          error?.message ||
          "There was an issue querying documents. Please make sure the backend is running and the search endpoint is available.",
      };
    }
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmedInput = input.trim();
    if (!trimmedInput) return;

    const userMessage: Message = { role: "user", content: trimmedInput };
    setMessages((prev) => [...prev, userMessage]);
    setInput("");

    setLoading(true);
    const assistantMessage = await fetchAssistantResponse(trimmedInput);
    setMessages((prev) => [...prev, assistantMessage]);
    setLoading(false);
  };

  return (
    <div className="h-screen flex flex-col p-8">
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="mb-6"
      >
        <div className="bg-white/10 backdrop-blur-md rounded-2xl p-6 border border-white/20">
          <h1 className="text-3xl font-bold text-white mb-2 flex items-center gap-2">
            <Sparkles className="text-[#F4E4B7]" />
            Query Assistant
          </h1>
          <p className="text-white/80">Ask me anything about institutional data and documents</p>
        </div>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.2 }}
        className="mb-6"
      >
        <h3 className="text-white/80 mb-3 text-sm font-medium">Ask questions about your institutional data below.</h3>
        <p className="text-white/60 text-sm">
          Queries are routed through the local Node.js backend. Make sure the backend is running before using this page.
        </p>
      </motion.div>

      <div className="flex-1 overflow-y-auto mb-6 space-y-4">
        {messages.length === 0 ? (
          <div className="rounded-3xl border border-white/10 bg-white/5 p-8 text-white/70 text-center">
            Start the conversation by typing a question below.
          </div>
        ) : (
          messages.map((message, index) => (
            <motion.div
              key={index}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4 }}
              className={`flex gap-3 ${message.role === "user" ? "justify-end" : "justify-start"}`}
            >
              {message.role === "assistant" && (
                <div className="w-10 h-10 bg-[#F4E4B7] rounded-full flex items-center justify-center flex-shrink-0">
                  <Bot className="text-[#7B3034]" size={20} />
                </div>
              )}

              <div
                className={`max-w-2xl ${
                  message.role === "user"
                    ? "bg-[#F4E4B7] text-[#7B3034]"
                    : "bg-white/10 backdrop-blur-md border border-white/20 text-white"
                } rounded-2xl p-4`}
              >
                <p className="leading-relaxed whitespace-pre-line">{message.content}</p>

                {message.sources && (
                  <div className="mt-4 pt-4 border-t border-white/20">
                    <p className="text-sm text-white/60 mb-2">Sources:</p>
                    <div className="space-y-2">
                      {message.sources.map((source, idx) => (
                        <div
                          key={idx}
                          className="flex items-center gap-2 text-sm bg-white/5 rounded-lg p-2 hover:bg-white/10 transition-all cursor-pointer"
                        >
                          <FileText size={16} className="text-[#F4E4B7]" />
                          <span>{source}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {message.role === "user" && (
                <div className="w-10 h-10 bg-white/20 rounded-full flex items-center justify-center flex-shrink-0">
                  <User className="text-white" size={20} />
                </div>
              )}
            </motion.div>
          ))
        )}

        {loading && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="flex gap-3"
          >
            <div className="w-10 h-10 bg-[#F4E4B7] rounded-full flex items-center justify-center flex-shrink-0">
              <Bot className="text-[#7B3034]" size={20} />
            </div>
            <div className="bg-white/10 backdrop-blur-md border border-white/20 rounded-2xl p-4">
              <div className="flex gap-2">
                <motion.div
                  animate={{ scale: [1, 1.2, 1] }}
                  transition={{ repeat: Infinity, duration: 1, delay: 0 }}
                  className="w-2 h-2 bg-white/60 rounded-full"
                />
                <motion.div
                  animate={{ scale: [1, 1.2, 1] }}
                  transition={{ repeat: Infinity, duration: 1, delay: 0.2 }}
                  className="w-2 h-2 bg-white/60 rounded-full"
                />
                <motion.div
                  animate={{ scale: [1, 1.2, 1] }}
                  transition={{ repeat: Infinity, duration: 1, delay: 0.4 }}
                  className="w-2 h-2 bg-white/60 rounded-full"
                />
              </div>
            </div>
          </motion.div>
        )}
      </div>

      <motion.form
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.3 }}
        onSubmit={handleSubmit}
        className="bg-white/10 backdrop-blur-md rounded-2xl p-4 border border-white/20"
      >
        <div className="flex gap-3">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about documents, notices, faculty data..."
            className="flex-1 bg-white/10 border border-white/30 rounded-lg px-4 py-3 text-white placeholder-white/50 focus:outline-none focus:border-[#F4E4B7] focus:ring-2 focus:ring-[#F4E4B7]/50 transition-all"
          />
          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            type="submit"
            disabled={loading || !input.trim()}
            className="px-6 py-3 bg-[#F4E4B7] text-[#7B3034] font-semibold rounded-lg hover:bg-[#E4D4A7] transition-all flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Send size={20} />
            Send
          </motion.button>
        </div>
      </motion.form>
    </div>
  );
}
