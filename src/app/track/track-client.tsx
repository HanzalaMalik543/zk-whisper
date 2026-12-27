"use client";

import { useState, useEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Search, ArrowRight, Shield } from "lucide-react";
import { m, Transition } from "framer-motion";
import { InnerPageShell } from "@/components/layout";
import {
  StatusBadge,
  SeverityBadge,
  CopyButton,
  EmptyState,
} from "@/components/v11";

type Status = "PENDING" | "UNDER_REVIEW" | "INVESTIGATING" | "RESOLVED" | "DISMISSED";
type Severity = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

interface TimelineEntry {
  createdAt: string;
  fromStatus: string | null;
  toStatus: string;
  publicNote: string | null;
}

interface TimelineResponse {
  status: Status;
  severity: Severity;
  submittedAt: string;
  lastActivityAt: string;
  chatEnabled: boolean;
  timeline: TimelineEntry[];
}

interface Message {
  id: string;
  senderRole: "REPORTER" | "ADMIN";
  body: string;
  createdAt: string;
}

interface MessagesResponse {
  status: Status;
  severity: Severity;
  lastActivityAt: string;
  messages: Message[];
}

type ViewPhase = "enter-id" | "timeline" | "messages";

const standardTransition: Transition = {
  duration: 0.5,
  ease: [0.22, 1, 0.36, 1] as const,
};

export default function TrackClient() {
  const searchParams = useSearchParams();
  const initialReportId = searchParams.get("id") || "";
  const initialToken = searchParams.get("token") || "";

  const [reportId, setReportId] = useState(initialReportId);
  const [replyToken, setReplyToken] = useState(initialToken);
  const [phase, setPhase] = useState<ViewPhase>("enter-id");

  const [timelineData, setTimelineData] = useState<TimelineResponse | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [messageInput, setMessageInput] = useState("");

  const [isLoadingTimeline, setIsLoadingTimeline] = useState(false);
  const [isLoadingMessages, setIsLoadingMessages] = useState(false);
  const [isSendingMessage, setIsSendingMessage] = useState(false);

  const [timelineError, setTimelineError] = useState<string | null>(null);
  const [messagesError, setMessagesError] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (initialReportId) {
      fetchTimeline(initialReportId);
    }
  }, [initialReportId]);

  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages]);

  async function fetchTimeline(id: string) {
    setIsLoadingTimeline(true);
    setTimelineError(null);

    try {
      const response = await fetch("/api/reports/" + id + "/timeline");

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || "Failed to fetch report");
      }

      const data: TimelineResponse = await response.json();
      setTimelineData(data);
      setPhase("timeline");
    } catch (err) {
      setTimelineError(err instanceof Error ? err.message : "An error occurred");
      setTimelineData(null);
    } finally {
      setIsLoadingTimeline(false);
    }
  }

  async function fetchMessages() {
    if (!replyToken.trim()) {
      setMessagesError("Reply token is required");
      return;
    }

    setIsLoadingMessages(true);
    setMessagesError(null);

    try {
      const response = await fetch("/api/reports/" + reportId + "/messages/read", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Report-Token": replyToken,
        },
        body: JSON.stringify({}),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || "Failed to fetch messages");
      }

      const data: MessagesResponse = await response.json();
      setMessages(data.messages);
      setPhase("messages");
    } catch (err) {
      setMessagesError(err instanceof Error ? err.message : "An error occurred");
    } finally {
      setIsLoadingMessages(false);
    }
  }

  async function sendMessage() {
    if (!messageInput.trim()) return;

    setIsSendingMessage(true);
    setSendError(null);

    try {
      const response = await fetch("/api/reports/" + reportId + "/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Report-Token": replyToken,
        },
        body: JSON.stringify({ body: messageInput.trim() }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || "Failed to send message");
      }

      const newMessage: Message = await response.json();
      setMessages((prev) => [...prev, newMessage]);
      setMessageInput("");
    } catch (err) {
      setSendError(err instanceof Error ? err.message : "An error occurred");
    } finally {
      setIsSendingMessage(false);
    }
  }

  function handleSubmitReportId(e: React.FormEvent) {
    e.preventDefault();
    if (reportId.trim()) {
      fetchTimeline(reportId.trim());
    }
  }

  function handleUnlockMessages(e: React.FormEvent) {
    e.preventDefault();
    fetchMessages();
  }

  function handleSendMessage(e: React.FormEvent) {
    e.preventDefault();
    sendMessage();
  }

  function formatDate(isoDate: string) {
    return new Date(isoDate).toLocaleString();
  }

  function formatStatusLabel(status: string) {
    return status.replace(/_/g, " ");
  }

  const isReportClosed = timelineData?.status === "RESOLVED" || timelineData?.status === "DISMISSED";
  const isChatUnavailable = timelineData && !timelineData.chatEnabled;

  return (
    <InnerPageShell
      eyebrow="Blind Relay · Case Tracking"
      title="Track Your Report"
      description="Enter your Report ID to view status updates and exchange secure messages with investigators."
      icon={<Search className="w-4 h-4" />}
    >
      {phase === "enter-id" && (
          <div className="grid gap-8 lg:grid-cols-12">
            <m.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={standardTransition}
              className="lg:col-span-7"
            >
              <div className="rounded-2xl border border-[var(--midnight-navy)]/10 bg-[var(--surface)] p-8 shadow-sm hover:shadow-lg hover:shadow-[var(--electric-cyan)]/5 hover:border-[var(--electric-cyan)]/30 transition-all">
                <h2 className="text-xl font-semibold text-[var(--midnight-navy)] mb-2 font-display">
                  Enter Report ID
                </h2>
                <p className="text-[var(--ink-secondary)] mb-6">
                  Your Report ID was provided when you submitted your report
                </p>

                <form onSubmit={handleSubmitReportId}>
                  <label
                    htmlFor="report-id"
                    className="block text-sm font-medium text-[var(--ink-secondary)] mb-2"
                  >
                    Report ID
                  </label>
                  <input
                    id="report-id"
                    type="text"
                    value={reportId}
                    onChange={(e) => setReportId(e.target.value)}
                    placeholder="e.g. rpt_abc123xyz..."
                    className="w-full px-4 py-3 bg-[var(--surface-muted)] border border-[var(--midnight-navy)]/15 rounded-lg text-[var(--ink-primary)] placeholder-[var(--ink-muted)] focus:outline-none focus:ring-2 focus:ring-[#00E5FF]/30 focus:border-[var(--electric-cyan)]"
                  />

                  {timelineError && (
                    <p className="mt-3 text-sm text-[var(--crimson)]">
                      {timelineError}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={isLoadingTimeline || !reportId.trim()}
                    className="mt-4 w-full px-4 py-3 bg-[var(--royal-sapphire)] text-white font-medium rounded-lg hover:bg-[var(--royal-sapphire-hover)] disabled:bg-[#1B2644]/15 disabled:text-[#1B2644]/45 disabled:cursor-not-allowed transition-colors"
                  >
                    {isLoadingTimeline ? "Loading..." : "Track Report"}
                  </button>
                </form>
              </div>
            </m.div>

            <m.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ ...standardTransition, delay: 0.1 }}
              className="lg:col-span-5"
            >
              <div className="rounded-2xl border border-[var(--midnight-navy)]/10 bg-[var(--surface)] p-6 shadow-sm hover:shadow-lg hover:shadow-[var(--royal-sapphire)]/5 hover:border-[var(--royal-sapphire)]/30 transition-all">
                <h3 className="text-lg font-semibold text-[var(--midnight-navy)] mb-4 font-display">
                  How Case Tracking Works
                </h3>
                
                <div className="space-y-4 mb-6">
                  <div className="flex gap-3">
                    <div className="flex-shrink-0 w-7 h-7 rounded-full bg-[var(--electric-cyan)]/10 flex items-center justify-center text-xs font-bold text-[var(--electric-cyan-dark)]">
                      1
                    </div>
                    <div>
                      <p className="text-sm font-medium text-[var(--midnight-navy)]">Enter Report ID</p>
                      <p className="text-xs text-[var(--ink-muted)]">The unique ID from your submission receipt</p>
                    </div>
                  </div>
                  <div className="flex gap-3">
                    <div className="flex-shrink-0 w-7 h-7 rounded-full bg-[var(--electric-cyan)]/10 flex items-center justify-center text-xs font-bold text-[var(--electric-cyan-dark)]">
                      2
                    </div>
                    <div>
                      <p className="text-sm font-medium text-[var(--midnight-navy)]">Review Status Timeline</p>
                      <p className="text-xs text-[var(--ink-muted)]">See investigation progress and updates</p>
                    </div>
                  </div>
                  <div className="flex gap-3">
                    <div className="flex-shrink-0 w-7 h-7 rounded-full bg-[var(--electric-cyan)]/10 flex items-center justify-center text-xs font-bold text-[var(--electric-cyan-dark)]">
                      3
                    </div>
                    <div>
                      <p className="text-sm font-medium text-[var(--midnight-navy)]">Exchange Blind Replies</p>
                      <p className="text-xs text-[var(--ink-muted)]">Communicate securely with investigators</p>
                    </div>
                  </div>
                </div>

                <div className="rounded-lg bg-[var(--surface-muted)] p-4 mb-4">
                  <div className="flex items-center gap-2 mb-2">
                    <Shield className="w-4 h-4 text-[var(--electric-cyan-dark)]" />
                    <span className="text-sm font-medium text-[var(--midnight-navy)]">Privacy Protected</span>
                  </div>
                  <p className="text-xs text-[var(--ink-muted)]">
                    No login, email, or wallet required. Your identity remains completely anonymous.
                  </p>
                </div>

                <Link
                  href="/submit-report"
                  className="flex items-center justify-between p-3 rounded-lg border border-[var(--midnight-navy)]/10 hover:border-[var(--royal-sapphire)]/30 hover:bg-[var(--royal-sapphire)]/5 transition-all group"
                >
                  <span className="text-sm font-medium text-[var(--midnight-navy)]">Submit a New Report</span>
                  <ArrowRight className="w-4 h-4 text-[var(--royal-sapphire)] group-hover:translate-x-1 transition-transform" />
                </Link>
              </div>
            </m.div>
          </div>
        )}

        {phase === "timeline" && timelineData && (
          <div className="space-y-6">
            <m.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={standardTransition}
            >
              <button
                onClick={() => {
                  setPhase("enter-id");
                  setTimelineData(null);
                  setReportId("");
                  setReplyToken("");
                }}
                className="text-[var(--royal-sapphire)] hover:underline text-sm font-medium mb-6 inline-block"
              >
                ? Track another report
              </button>

              <div className="rounded-2xl border border-[var(--midnight-navy)]/10 bg-[var(--surface)] p-6 shadow-sm">
                <div className="flex items-start justify-between mb-4">
                  <h2 className="text-xl font-semibold text-[var(--midnight-navy)] font-display">
                    Report Status
                  </h2>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-[var(--ink-muted)] font-mono">
                      {reportId.slice(0, 8)}...
                    </span>
                    <CopyButton text={reportId} />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 mb-4">
                  <div>
                    <p className="text-xs text-[var(--ink-muted)] mb-1">Status</p>
                    <StatusBadge status={timelineData.status} />
                  </div>
                  <div>
                    <p className="text-xs text-[var(--ink-muted)] mb-1">Severity</p>
                    <SeverityBadge severity={timelineData.severity} />
                  </div>
                  <div>
                    <p className="text-xs text-[var(--ink-muted)] mb-1">Submitted</p>
                    <p className="text-sm text-[var(--ink-primary)]">
                      {formatDate(timelineData.submittedAt)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-[var(--ink-muted)] mb-1">Last Activity</p>
                    <p className="text-sm text-[var(--ink-primary)]">
                      {formatDate(timelineData.lastActivityAt)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-4 border-t border-[var(--midnight-navy)]/10">
                  <span className={"w-2 h-2 rounded-full " + (timelineData.chatEnabled ? "bg-[var(--emerald)]" : "bg-[var(--ink-muted)]")} />
                  <span className="text-sm text-[var(--ink-secondary)]">
                    {timelineData.chatEnabled ? "Chat enabled" : "Chat unavailable (legacy report)"}
                  </span>
                </div>
              </div>
            </m.div>

            <m.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ ...standardTransition, delay: 0.1 }}
              className="rounded-2xl border border-[var(--midnight-navy)]/10 bg-[var(--surface)] p-6 shadow-sm"
            >
              <h3 className="text-lg font-semibold text-[var(--midnight-navy)] mb-4 font-display">
                Timeline
              </h3>

              {timelineData.timeline.length === 0 ? (
                <p className="text-sm text-[var(--ink-muted)]">No status changes yet</p>
              ) : (
                <div className="space-y-4">
                  {timelineData.timeline.map((entry, index) => (
                    <div
                      key={index}
                      className="relative pl-6 pb-4 border-l-2 border-[var(--midnight-navy)]/10 last:pb-0"
                    >
                      <div className="absolute left-[-5px] top-0 w-2 h-2 rounded-full bg-[var(--royal-sapphire)]" />
                      <p className="text-xs text-[var(--ink-muted)] mb-1">{formatDate(entry.createdAt)}</p>
                      <p className="text-sm text-[var(--ink-primary)]">
                        {entry.fromStatus ? (
                          <>
                            <span className="text-[var(--ink-muted)]">{formatStatusLabel(entry.fromStatus)}</span>
                            {" ? "}
                            <span className="font-medium">{formatStatusLabel(entry.toStatus)}</span>
                          </>
                        ) : (
                          <span className="font-medium">{formatStatusLabel(entry.toStatus)}</span>
                        )}
                      </p>
                      {entry.publicNote && (
                        <p className="mt-2 text-sm text-[var(--ink-secondary)] bg-[var(--surface-muted)] rounded-lg p-3">
                          {entry.publicNote}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </m.div>

            {timelineData.chatEnabled && (
              <m.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ ...standardTransition, delay: 0.2 }}
                className="rounded-2xl border border-[var(--midnight-navy)]/10 bg-[var(--surface)] p-6 shadow-sm"
              >
                <h3 className="text-lg font-semibold text-[var(--midnight-navy)] mb-2 font-display">
                  Access Messages
                </h3>
                <p className="text-sm text-[var(--ink-secondary)] mb-4">
                  Enter your reply token to view and send messages
                </p>

                <form onSubmit={handleUnlockMessages}>
                  <input
                    type="text"
                    value={replyToken}
                    onChange={(e) => setReplyToken(e.target.value)}
                    placeholder="Enter your reply token"
                    className="w-full px-4 py-3 bg-[var(--surface-muted)] border border-[var(--midnight-navy)]/15 rounded-lg text-[var(--ink-primary)] placeholder-[var(--ink-muted)] focus:outline-none focus:ring-2 focus:ring-[#00E5FF]/30 focus:border-[var(--electric-cyan)] font-mono text-sm"
                  />

                  {messagesError && (
                    <p className="mt-3 text-sm text-[var(--crimson)]">{messagesError}</p>
                  )}

                  <button
                    type="submit"
                    disabled={isLoadingMessages || !replyToken.trim()}
                    className="mt-4 w-full px-4 py-3 bg-[var(--royal-sapphire)] text-white font-medium rounded-lg hover:bg-[var(--royal-sapphire-hover)] disabled:bg-[#1B2644]/15 disabled:text-[#1B2644]/45 disabled:cursor-not-allowed transition-colors"
                  >
                    {isLoadingMessages ? "Unlocking..." : "Unlock Messages"}
                  </button>
                </form>
              </m.div>
            )}
          </div>
        )}

        {phase === "messages" && timelineData && (
          <div className="space-y-6">
            <m.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={standardTransition}
            >
              <button
                onClick={() => setPhase("timeline")}
                className="text-[var(--royal-sapphire)] hover:underline text-sm font-medium mb-6 inline-block"
              >
                ? Back to timeline
              </button>

              <div className="rounded-2xl border border-[var(--midnight-navy)]/10 bg-[var(--surface)] p-6 shadow-sm">
                <div className="flex items-start justify-between mb-4">
                  <h2 className="text-xl font-semibold text-[var(--midnight-navy)] font-display">
                    Messages
                  </h2>
                  <div className="flex items-center gap-3">
                    <StatusBadge status={timelineData.status} />
                    <SeverityBadge severity={timelineData.severity} />
                  </div>
                </div>

                {isChatUnavailable && (
                  <div className="mb-4 p-4 bg-[var(--amber-soft)] border border-[var(--amber)] rounded-lg">
                    <p className="text-sm text-[var(--amber)]">Chat unavailable for legacy reports</p>
                  </div>
                )}

                {isReportClosed && (
                  <div className="mb-4 p-4 bg-[var(--surface-muted)] border border-[var(--midnight-navy)]/10 rounded-lg">
                    <p className="text-sm text-[var(--ink-secondary)]">
                      This report has been {timelineData.status.toLowerCase()}. Replies are disabled.
                    </p>
                  </div>
                )}

                <div className="max-h-96 overflow-y-auto mb-4 space-y-3">
                  {messages.length === 0 ? (
                    <EmptyState
                      title="No messages yet"
                      description="Start a conversation with the investigation team"
                    />
                  ) : (
                    messages.map((message) => (
                      <div
                        key={message.id}
                        className={"p-4 rounded-lg " +
                          (message.senderRole === "REPORTER"
                            ? "bg-[var(--accent-wash)] ml-8"
                            : "bg-[var(--surface-muted)] mr-8")}
                      >
                        <div className="flex items-center justify-between mb-2">
                          <span
                            className={"text-xs font-medium px-2 py-1 rounded " +
                              (message.senderRole === "REPORTER"
                                ? "bg-[var(--royal-sapphire)] text-white"
                                : "bg-[var(--slate-status)] text-white")}
                          >
                            {message.senderRole === "REPORTER" ? "You" : "Admin"}
                          </span>
                          <span className="text-xs text-[var(--ink-muted)]">
                            {formatDate(message.createdAt)}
                          </span>
                        </div>
                        <p className="text-sm text-[var(--ink-primary)] whitespace-pre-wrap">
                          {message.body}
                        </p>
                      </div>
                    ))
                  )}
                  <div ref={messagesEndRef} />
                </div>

                {!isReportClosed && !isChatUnavailable && (
                  <form onSubmit={handleSendMessage} className="pt-4 border-t border-[var(--midnight-navy)]/10">
                    <textarea
                      value={messageInput}
                      onChange={(e) => setMessageInput(e.target.value)}
                      placeholder="Type your message..."
                      rows={3}
                      className="w-full px-4 py-3 bg-[var(--surface-muted)] border border-[var(--midnight-navy)]/15 rounded-lg text-[var(--ink-primary)] placeholder-[var(--ink-muted)] focus:outline-none focus:ring-2 focus:ring-[#00E5FF]/30 focus:border-[var(--electric-cyan)] resize-none"
                    />

                    {sendError && (
                      <p className="mt-2 text-sm text-[var(--crimson)]">{sendError}</p>
                    )}

                    <button
                      type="submit"
                      disabled={isSendingMessage || !messageInput.trim()}
                      className="mt-3 w-full px-4 py-3 bg-[var(--royal-sapphire)] text-white font-medium rounded-lg hover:bg-[var(--royal-sapphire-hover)] disabled:bg-[#1B2644]/15 disabled:text-[#1B2644]/45 disabled:cursor-not-allowed transition-colors"
                    >
                      {isSendingMessage ? "Sending..." : "Send Message"}
                    </button>
                  </form>
                )}

                {(isReportClosed || isChatUnavailable) && (
                  <div className="pt-4 border-t border-[var(--midnight-navy)]/10">
                    <div className="p-4 bg-[var(--surface-muted)] rounded-lg">
                      <p className="text-sm text-[var(--ink-muted)] text-center">
                        {isChatUnavailable
                          ? "Chat is not available for this report"
                          : "Replies are disabled for resolved or dismissed reports"}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </m.div>
          </div>
        )}
    </InnerPageShell>
  );
}

