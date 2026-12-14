import { useEffect, useState, FormEvent } from "react";
import { motion } from "motion/react";
import { Mail, Download, LogOut, ArrowLeft } from "lucide-react";
import { Link } from "react-router";
import bgImage from "figma:asset/7a7cc6de9d9f400c5eb0e9e4dc317f6941cab6fe.png";
import { backendFetch, openPrivateFile } from "../../lib/apiClient";

interface GmailMessage {
  id: string;
  threadId: string;
  from: string;
  to: string;
  subject: string;
  snippet: string;
  internalDate: string;
  labelIds?: string[];
}

interface GmailAttachment {
  id: string;
  filename: string;
  mimeType: string;
  size: number;
}

interface GmailMessageDetail extends GmailMessage {
  body: string;
  bodyText?: string;
  bodyHtml?: string;
  attachments: GmailAttachment[];
  persistedAttachments?: Array<{ id: number; filename: string; mime_type: string; size_bytes: number; file_path: string }>;
  persistedExtracted?: Array<{ id: number; text_content: string }>;
  persistedCharts?: Array<{ id: number; title: string; chart_type: string; data: any }>;
  thread?: any[];
}

export default function ExFacultyDashboardPage() {
  const [authorized, setAuthorized] = useState(false);
  const [messages, setMessages] = useState<GmailMessage[]>([]);
  const [selectedMessage, setSelectedMessage] = useState<GmailMessageDetail | null>(null);
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState<string | null>(null);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginData, setLoginData] = useState({ email: "", password: "" });

  const getAuthToken = () => {
    if (typeof window === "undefined") return null;
    return localStorage.getItem("nexora_token");
  };

  const saveAuthToken = (newToken: string) => {
    localStorage.setItem("nexora_token", newToken);
    setToken(newToken);
  };

  const clearAuthToken = () => {
    localStorage.removeItem("nexora_token");
    setToken(null);
  };

  useEffect(() => {
    setToken(getAuthToken());

    const fragment = window.location.hash || "";
    if (fragment.includes("gmail_tokens=")) {
      const parts = fragment.split("gmail_tokens=");
      const encoded = parts[1].split("&")[0];
      try {
        const decoded = JSON.parse(atob(encoded));
        (async () => {
          const authToken = getAuthToken();
          if (authToken) {
            const res = await fetch("/api/gmail/save-tokens", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${authToken}`,
              },
              body: JSON.stringify({ tokens: decoded }),
            });
            if (res.ok) {
              // Clear fragment and refresh Gmail status/messages immediately
              window.location.hash = "";
              setAuthorized(true);
              await loadMessages();
            } else {
              const err = await res.json().catch(() => ({}));
              setError(err?.message || "Failed to save Gmail tokens");
            }
          }
        })();
      } catch (e) {
        console.warn("Could not parse Gmail tokens from redirect", e);
      }
    }

    checkGmailStatus();
  }, []);

  const checkGmailStatus = async () => {
    try {
      setStatus("checking");
      const authToken = getAuthToken();
      setToken(authToken);

      if (!authToken) {
        clearAuthToken();
        setAuthorized(false);
        setStatus("unauthorized");
        return;
      }

      const data = await backendFetch("/gmail/status");
      if (!data.authorized) {
        setAuthorized(false);
        setStatus("unauthorized");
        return;
      }

      setAuthorized(true);
      loadMessages();
    } catch (err) {
      clearAuthToken();
      setError(err instanceof Error ? err.message : "Unknown error");
      setStatus("unauthorized");
      setAuthorized(false);
    }
  };

  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    try {
      setLoginLoading(true);
      setError(null);
      setLoginError(null);
      const response = await backendFetch("/auth/login", {
        method: "POST",
        body: JSON.stringify({
          email: loginData.email,
          password: loginData.password,
        }),
      });
      const newToken = response?.session?.access_token;
      if (!newToken) {
        throw new Error("Login failed. Please check your credentials.");
      }
      saveAuthToken(newToken);
      setStatus("checking");
      await checkGmailStatus();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Login failed.";
      setError(message);
      setLoginError(message);
      setStatus("error");
    } finally {
      setLoginLoading(false);
    }
  };

  const startGmailAuth = async () => {
    try {
      setStatus("authenticating");
      const authToken = getAuthToken();
      if (!authToken) {
        setError("Please login before connecting Gmail.");
        setStatus("error");
        return;
      }

      const response = await fetch("/api/gmail/auth-url", {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = await response.json();

      if (!response.ok || !data?.authUrl) {
        setError(data?.message || "Could not get Gmail auth URL.");
        setStatus("error");
        return;
      }

      window.location.href = data.authUrl;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Auth failed");
      setStatus("error");
    }
  };

  const loadMessages = async () => {
    try {
      setStatus("loading");
      const response = await fetch("/api/gmail/messages", {
        headers: { Authorization: `Bearer ${getAuthToken()}` },
      });
      const data = await response.json();
      setMessages(data.messages || []);
      setStatus("ready");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load messages");
      setStatus("error");
    }
  };

  const openMessage = async (messageId: string) => {
    try {
      console.log('Opening message:', messageId);
      const response = await fetch(`/api/gmail/messages/${messageId}`, {
        headers: { Authorization: `Bearer ${getAuthToken()}` },
      });
      console.log('Response status:', response.status);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }
      const data = await response.json();
      console.log('Message data received:', { id: data.message?.id, hasBody: !!data.message?.body });
      setSelectedMessage(data.message);
      console.log('State set, selectedMessage should update');
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : "Failed to load message";
      console.error('Error opening message:', errorMsg);
      setError(errorMsg);
    }
  };

  const downloadAttachment = async (messageId: string, attachmentId: string, filename: string) => {
    try {
      const response = await fetch(`/api/gmail/attachments/${messageId}/${attachmentId}`, {
        headers: { Authorization: `Bearer ${getAuthToken()}` },
      });
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to download attachment");
    }
  };

  const openPersistedAttachment = (filePath: string) => {
    if (filePath.startsWith("/uploads/")) {
      openPrivateFile(filePath);
    } else {
      window.open(filePath, "_blank");
    }
  };

  return (
    <div className="min-h-screen relative overflow-hidden bg-black">
      {/* Background */}
      <div
        className="fixed inset-0 z-0"
        style={{
          backgroundImage: `linear-gradient(180deg, rgba(11,17,21,0.6), rgba(11,17,21,0.85)), url(${bgImage})`,
          backgroundSize: "cover",
          backgroundPosition: "center",
          filter: "saturate(0.8) brightness(0.6)",
        }}
      />

      <div className="relative z-10">
        {/* Header */}
        <div className="border-b border-white/10 bg-black/40 backdrop-blur-sm">
          <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Mail className="w-6 h-6 text-[#F4E4B7]" />
              <h1 className="text-2xl font-bold text-white">Gmail Dashboard</h1>
            </div>
            <div className="flex items-center gap-4">
              {authorized && (
                <button
                  onClick={() => {
                    localStorage.removeItem("nexora_token");
                    setToken(null);
                    setAuthorized(false);
                    setStatus("unauthorized");
                    setMessages([]);
                    setSelectedMessage(null);
                  }}
                  className="flex items-center gap-2 px-4 py-2 text-white/70 hover:text-white transition-colors"
                >
                  <LogOut size={18} />
                  Logout
                </button>
              )}
              <Link
                to="/nexora-mails"
                className="flex items-center gap-2 px-4 py-2 text-white/70 hover:text-white transition-colors"
              >
                <ArrowLeft size={18} />
                Back
              </Link>
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="max-w-7xl mx-auto px-6 py-8">
          {!authorized ? (
            !token ? (
              <motion.form
                onSubmit={handleLogin}
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="bg-white/10 backdrop-blur-md rounded-2xl p-10 border border-white/20 max-w-md mx-auto"
              >
                <Mail className="w-16 h-16 text-[#F4E4B7] mx-auto mb-6" />
                <h2 className="text-2xl font-bold text-white mb-4">Login to Connect Gmail</h2>
                <p className="text-white/70 mb-8">
                  Enter your Nexora credentials here and then connect your Gmail account.
                </p>
                <div className="space-y-5 mb-6 text-left">
                  <label className="block text-white/90 font-medium mb-2">Email or College ID</label>
                  <input
                    value={loginData.email}
                    onChange={(e) => setLoginData({ ...loginData, email: e.target.value })}
                    className="w-full px-4 py-3 rounded-xl border border-white/20 bg-black/30 text-white placeholder:text-white/40 focus:outline-none focus:ring-2 focus:ring-[#F4E4B7]/50"
                    placeholder="Enter email or college ID"
                    required
                  />
                  <label className="block text-white/90 font-medium mb-2">Password</label>
                  <input
                    type="password"
                    value={loginData.password}
                    onChange={(e) => setLoginData({ ...loginData, password: e.target.value })}
                    className="w-full px-4 py-3 rounded-xl border border-white/20 bg-black/30 text-white placeholder:text-white/40 focus:outline-none focus:ring-2 focus:ring-[#F4E4B7]/50"
                    placeholder="Enter password"
                    required
                  />
                  {loginError && (
                    <div role="alert" className="mt-3 rounded-xl bg-red-500/10 border border-red-500/30 px-4 py-3 text-sm text-red-100">
                      {loginError}
                    </div>
                  )}
                </div>
                <button
                  type="submit"
                  disabled={loginLoading}
                  className="w-full px-6 py-3 bg-[#F4E4B7] text-[#7B3034] font-bold rounded-lg hover:bg-[#E4D4A7] transition-all disabled:opacity-50"
                >
                  {loginLoading ? "Logging in..." : "Login"}
                </button>
                <p className="mt-5 text-sm text-white/70">
                  Need an account? <Link to="/signup" className="text-[#F4E4B7] underline">Sign up</Link>
                </p>
              </motion.form>
            ) : (
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="bg-white/10 backdrop-blur-md rounded-2xl p-12 border border-white/20 text-center max-w-md mx-auto"
              >
                <Mail className="w-16 h-16 text-[#F4E4B7] mx-auto mb-6" />
                <h2 className="text-2xl font-bold text-white mb-4">Connect Your Gmail</h2>
                <p className="text-white/70 mb-8">
                  You are logged in, but Gmail is not yet connected. Click the button to start OAuth.
                </p>
                <button
                  onClick={startGmailAuth}
                  disabled={status === "authenticating"}
                  className="w-full px-6 py-3 bg-[#F4E4B7] text-[#7B3034] font-bold rounded-lg hover:bg-[#E4D4A7] transition-all disabled:opacity-50"
                >
                  {status === "authenticating" ? "Authenticating..." : "Connect Gmail"}
                </button>
              </motion.div>
            )
          ) : (
            <div className="grid lg:grid-cols-3 gap-6">
              {/* Message List */}
              <motion.div
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                className="lg:col-span-1 bg-white/10 backdrop-blur-md rounded-2xl border border-white/20 overflow-hidden"
              >
                <div className="p-4 border-b border-white/10">
                  <h3 className="text-lg font-bold text-white">Messages ({messages.length})</h3>
                </div>
                <div className="divide-y divide-white/10 max-h-96 overflow-y-auto">
                  {messages.map((msg) => (
                    <motion.button
                      key={msg.id}
                      onClick={() => openMessage(msg.id)}
                      whileHover={{ backgroundColor: "rgba(255, 255, 255, 0.08)" }}
                      className="w-full text-left p-4 transition-colors"
                    >
                      <p className="text-sm font-semibold text-white truncate">{msg.from}</p>
                      <p className="text-xs text-white/60 mt-1 truncate">{msg.subject}</p>
                      <p className="text-xs text-white/40 mt-2 line-clamp-2">{msg.snippet}</p>
                    </motion.button>
                  ))}
                </div>
              </motion.div>

              {/* Message Detail */}
              <motion.div
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                className="lg:col-span-2 bg-white/10 backdrop-blur-md rounded-2xl border border-white/20 p-6"
              >
                {selectedMessage ? (
                  <div>
                    <h3 className="text-xl font-bold text-white mb-2">{selectedMessage.subject}</h3>
                    <p className="text-sm text-white/70 mb-4">From: {selectedMessage.from}</p>
                    <div className="prose prose-invert max-w-none mb-6 text-white/90">
                      {selectedMessage.bodyHtml ? (
                        <div
                          className="prose prose-invert"
                          dangerouslySetInnerHTML={{ __html: selectedMessage.bodyHtml }}
                        />
                      ) : (
                        <pre className="whitespace-pre-wrap text-sm leading-6">{selectedMessage.bodyText || selectedMessage.body}</pre>
                      )}
                    </div>
                    {(selectedMessage.attachments && selectedMessage.attachments.length > 0) || (selectedMessage.persistedAttachments && selectedMessage.persistedAttachments.length > 0) ? (
                      <div className="border-t border-white/10 pt-6">
                        <h4 className="text-sm font-bold text-white mb-3">Attachments</h4>
                        <div className="space-y-3">
                          {selectedMessage.attachments?.map((att) => (
                            <div key={`payload-${att.id}`} className="flex items-center justify-between p-3 bg-white/5 hover:bg-white/10 rounded-lg transition-colors gap-4">
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-white truncate">{att.filename}</p>
                                <p className="text-xs text-white/50">{att.mimeType} · {att.size ?? 0} bytes</p>
                              </div>
                              <button
                                type="button"
                                onClick={() => downloadAttachment(selectedMessage.id, att.id, att.filename)}
                                className="inline-flex items-center gap-2 rounded-lg bg-[#F4E4B7]/10 px-3 py-2 text-xs font-semibold text-[#F4E4B7] hover:bg-[#F4E4B7]/20"
                              >
                                <Download size={16} />
                                Download
                              </button>
                            </div>
                          ))}

                          {selectedMessage.persistedAttachments?.map((att) => (
                            <div key={`persisted-${att.id}`} className="flex items-center justify-between p-3 bg-white/5 hover:bg-white/10 rounded-lg transition-colors gap-4">
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-white truncate">{att.filename}</p>
                                <p className="text-xs text-white/50">{att.mime_type} · {att.size_bytes ?? 0} bytes</p>
                              </div>
                              <button
                                type="button"
                                onClick={() => openPersistedAttachment(att.file_path)}
                                className="inline-flex items-center gap-2 rounded-lg bg-[#F4E4B7]/10 px-3 py-2 text-xs font-semibold text-[#F4E4B7] hover:bg-[#F4E4B7]/20"
                              >
                                <Download size={16} />
                                Open / Download
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="border-t border-white/10 pt-6">
                        <h4 className="text-sm font-bold text-white mb-3">Attachments</h4>
                        <p className="text-sm text-white/60">No attachments for this message.</p>
                      </div>
                    )}

                    {selectedMessage.persistedExtracted && selectedMessage.persistedExtracted.length > 0 && (
                      <div className="mt-6 border-t border-white/10 pt-6">
                        <h4 className="text-sm font-bold text-white mb-3">Extracted Text</h4>
                        <div className="space-y-3 text-white/80 text-sm">
                          {selectedMessage.persistedExtracted.map((e) => (
                            <div key={e.id} className="bg-white/5 p-3 rounded-md">
                              <pre className="whitespace-pre-wrap text-xs">{e.text_content}</pre>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {selectedMessage.persistedCharts && selectedMessage.persistedCharts.length > 0 && (
                      <div className="mt-6 border-t border-white/10 pt-6">
                        <h4 className="text-sm font-bold text-white mb-3">Auto-generated Charts / Tables</h4>
                        <div className="space-y-4">
                          {selectedMessage.persistedCharts.map((c) => (
                            <div key={c.id} className="bg-white/5 p-3 rounded-md text-white/90">
                              <p className="font-semibold">{c.title} — {c.chart_type}</p>
                              <pre className="text-xs whitespace-pre-wrap">{JSON.stringify(c.data, null, 2)}</pre>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="flex items-center justify-center h-64 text-white/60">
                    Select a message to view details
                  </div>
                )}
              </motion.div>
            </div>
          )}

          {error && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="fixed bottom-4 right-4 bg-red-500/20 border border-red-500/50 rounded-lg p-4 max-w-sm text-red-200"
            >
              {error}
            </motion.div>
          )}
        </div>
      </div>
    </div>
  );
}
