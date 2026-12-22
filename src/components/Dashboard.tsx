"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { UserButton } from "@clerk/nextjs";
import {
  Award,
  Bell,
  Check,
  Plus,
  RotateCcw,
  Shield,
  Trash2,
  Wrench,
  X,
} from "lucide-react";
import { api } from "@convex/_generated/api";
import { Id } from "@convex/_generated/dataModel";
import {
  formatCategoryLabel,
  formatRelativeTime,
  TOOL_CATEGORIES,
  ToolCategory,
  ToolCondition,
} from "@/lib/constants";
import { BorrowRequestModal, ToolFormModal } from "@/components/ToolModals";

type TabId = "all" | "my-listings" | "my-requests" | "incoming" | "admin";

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    pending: "bg-amber-50 text-amber-700 border-amber-200",
    approved: "bg-emerald-50 text-emerald-700 border-emerald-200",
    declined: "bg-red-50 text-red-700 border-red-200",
    returned: "bg-stone-100 text-stone-700 border-stone-200",
  };
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${
        styles[status] ?? "bg-stone-100 text-stone-700 border-stone-200"
      }`}
    >
      {status}
    </span>
  );
}

function AutomationActivityBadge({
  event,
  timestamp,
}: {
  event?: string;
  timestamp?: number;
}) {
  if (!event || !timestamp) return null;
  return (
    <div className="mt-2 inline-flex items-center gap-1.5 rounded-md bg-sky-50 px-2 py-1 text-xs text-sky-700">
      <Bell className="h-3.5 w-3.5 shrink-0" />
      <span>
        {event} · {formatRelativeTime(timestamp)}
      </span>
    </div>
  );
}

export function Dashboard() {
  const ensureCurrentUser = useMutation(api.users.ensureCurrentUser);
  const currentUser = useQuery(api.users.getCurrentUser);

  const [activeTab, setActiveTab] = useState<TabId>("all");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingTool, setEditingTool] = useState<{
    _id: Id<"tools">;
    name: string;
    category: ToolCategory;
    condition: ToolCondition;
    description: string;
  } | null>(null);
  const [borrowingTool, setBorrowingTool] = useState<{
    _id: Id<"tools">;
    name: string;
  } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    void ensureCurrentUser();
  }, [ensureCurrentUser]);

  const isAdmin = currentUser?.role === "admin";

  const tools = useQuery(
    api.tools.listTools,
    currentUser ? { category: selectedCategory } : "skip"
  );
  const myListings = useQuery(
    api.tools.listMyListings,
    currentUser ? {} : "skip"
  );
  const myRequests = useQuery(
    api.loans.listMyRequests,
    currentUser ? {} : "skip"
  );
  const incomingRequests = useQuery(
    api.loans.listIncomingRequests,
    currentUser ? {} : "skip"
  );
  const allLoans = useQuery(
    api.loans.listAllLoans,
    isAdmin ? {} : "skip"
  );
  const allUsers = useQuery(
    api.users.listUsers,
    isAdmin ? {} : "skip"
  );

  const createTool = useMutation(api.tools.createTool);
  const updateTool = useMutation(api.tools.updateTool);
  const deleteTool = useMutation(api.tools.deleteTool);
  const createRequest = useMutation(api.loans.createRequest);
  const approveRequest = useMutation(api.loans.approveRequest);
  const declineRequest = useMutation(api.loans.declineRequest);
  const markReturned = useMutation(api.loans.markReturned);
  const setTrustedLender = useMutation(api.users.setTrustedLender);

  const runAction = async (fn: () => Promise<unknown>) => {
    setActionError(null);
    try {
      await fn();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Action could not be completed."
      );
    }
  };

  const tabs: { id: TabId; label: string; count?: number }[] = [
    { id: "all", label: "All Tools", count: tools?.length },
    { id: "my-listings", label: "My Listings", count: myListings?.length },
    { id: "my-requests", label: "My Requests", count: myRequests?.length },
    {
      id: "incoming",
      label: "Incoming Requests",
      count: incomingRequests?.filter((r) => r.status === "pending").length,
    },
    ...(isAdmin ? [{ id: "admin" as const, label: "Admin" }] : []),
  ];

  return (
    <div className="min-h-screen bg-stone-50">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-600 text-white">
              <Wrench className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-lg font-bold tracking-tight text-stone-900">
                  LendLoop
                </span>
                {isAdmin && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-purple-50 px-2 py-0.5 text-xs font-medium text-purple-700">
                    <Shield className="h-3 w-3" />
                    Admin
                  </span>
                )}
                {currentUser?.isTrustedLender && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">
                    <Award className="h-3 w-3" />
                    Trusted Lender
                  </span>
                )}
              </div>
              <p className="text-xs text-stone-500">
                Borrow what you need. Lend what you don&apos;t.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-sm font-medium text-white shadow-xs transition hover:bg-emerald-700 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              List a Tool
            </button>
            <UserButton />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        {actionError && (
          <div className="mb-4 flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <span>{actionError}</span>
            <button
              type="button"
              onClick={() => setActionError(null)}
              className="text-red-500 hover:text-red-700 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        <nav className="mb-6 flex flex-wrap gap-2 border-b border-stone-200 pb-3">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition cursor-pointer ${
                activeTab === tab.id
                  ? "bg-stone-900 text-white"
                  : "bg-white text-stone-600 hover:bg-stone-100"
              }`}
            >
              {tab.label}
              {tab.count !== undefined && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-xs ${
                    activeTab === tab.id
                      ? "bg-stone-700 text-stone-100"
                      : "bg-stone-100 text-stone-600"
                  }`}
                >
                  {tab.count}
                </span>
              )}
            </button>
          ))}
        </nav>

        {activeTab === "all" && (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedCategory("all")}
                className={`rounded-full px-3 py-1 text-xs font-medium transition cursor-pointer ${
                  selectedCategory === "all"
                    ? "bg-emerald-600 text-white"
                    : "border border-stone-200 bg-white text-stone-600 hover:bg-stone-100"
                }`}
              >
                All Categories
              </button>
              {TOOL_CATEGORIES.map((cat) => (
                <button
                  key={cat.value}
                  type="button"
                  onClick={() => setSelectedCategory(cat.value)}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition cursor-pointer ${
                    selectedCategory === cat.value
                      ? "bg-emerald-600 text-white"
                      : "border border-stone-200 bg-white text-stone-600 hover:bg-stone-100"
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            {tools === undefined ? (
              <p className="text-sm text-stone-500">Loading tools...</p>
            ) : tools.length === 0 ? (
              <div className="rounded-xl border border-dashed border-stone-300 bg-white p-8 text-center text-sm text-stone-500">
                No tools found in this category.
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {tools.map((tool) => {
                  const isOwn = tool.ownerId === currentUser?._id;
                  return (
                    <article
                      key={tool._id}
                      className="flex flex-col justify-between rounded-xl border border-stone-200 bg-white p-5 shadow-xs"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-semibold text-stone-900">
                            {tool.name}
                          </h3>
                          <span
                            className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                              tool.isAvailable
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-stone-100 text-stone-600"
                            }`}
                          >
                            {tool.isAvailable ? "Available" : "On Loan"}
                          </span>
                        </div>

                        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-stone-500">
                          <span className="rounded bg-stone-100 px-2 py-0.5 font-medium text-stone-700">
                            {formatCategoryLabel(tool.category)}
                          </span>
                          <span className="capitalize">
                            Condition: {tool.condition}
                          </span>
                        </div>

                        <p className="mt-3 text-sm text-stone-600">
                          {tool.description}
                        </p>
                      </div>

                      <div className="mt-4 border-t border-stone-100 pt-3 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs text-stone-500">
                          <span>Owner: {tool.ownerName}</span>
                          {tool.ownerIsTrustedLender && (
                            <span
                              title="Trusted Lender"
                              className="inline-flex items-center gap-0.5 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[11px] font-medium text-emerald-700"
                            >
                              <Award className="h-3 w-3" />
                              Trusted
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          {!isOwn && tool.isAvailable && (
                            <button
                              type="button"
                              onClick={() =>
                                setBorrowingTool({
                                  _id: tool._id,
                                  name: tool.name,
                                })
                              }
                              className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 cursor-pointer"
                            >
                              Borrow
                            </button>
                          )}
                          {(isOwn || isAdmin) && (
                            <button
                              type="button"
                              title="Delete listing"
                              onClick={() =>
                                void runAction(() =>
                                  deleteTool({ toolId: tool._id })
                                )
                              }
                              className="rounded-lg border border-red-200 p-1.5 text-red-600 hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {activeTab === "my-listings" && (
          <section className="space-y-3">
            {myListings === undefined ? (
              <p className="text-sm text-stone-500">Loading your listings...</p>
            ) : myListings.length === 0 ? (
              <div className="rounded-xl border border-dashed border-stone-300 bg-white p-8 text-center text-sm text-stone-500">
                You haven&apos;t listed any tools yet. Click &ldquo;List a
                Tool&rdquo; to share one!
              </div>
            ) : (
              myListings.map((tool) => (
                <div
                  key={tool._id}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-stone-200 bg-white p-4 sm:flex-row sm:items-center"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold text-stone-900">
                        {tool.name}
                      </h3>
                      <span className="rounded bg-stone-100 px-2 py-0.5 text-xs text-stone-700">
                        {formatCategoryLabel(tool.category)}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                          tool.isAvailable
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-stone-100 text-stone-600"
                        }`}
                      >
                        {tool.isAvailable ? "Available" : "Unavailable"}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-stone-600">
                      {tool.description}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setEditingTool({
                          _id: tool._id,
                          name: tool.name,
                          category: tool.category,
                          condition: tool.condition,
                          description: tool.description,
                        })
                      }
                      className="rounded-lg border border-stone-300 px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50 cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void runAction(() => deleteTool({ toolId: tool._id }))
                      }
                      className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))
            )}
          </section>
        )}

        {activeTab === "my-requests" && (
          <section className="space-y-3">
            {myRequests === undefined ? (
              <p className="text-sm text-stone-500">Loading your requests...</p>
            ) : myRequests.length === 0 ? (
              <div className="rounded-xl border border-dashed border-stone-300 bg-white p-8 text-center text-sm text-stone-500">
                You haven&apos;t requested any tools yet.
              </div>
            ) : (
              myRequests.map((loan) => (
                <div
                  key={loan._id}
                  className="rounded-xl border border-stone-200 bg-white p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-semibold text-stone-900">
                        {loan.toolName}
                      </h3>
                      <p className="text-xs text-stone-500">
                        Owner: {loan.ownerName} · {loan.startDate} to{" "}
                        {loan.endDate}
                      </p>
                    </div>
                    <StatusBadge status={loan.status} />
                  </div>
                  {loan.notes && (
                    <p className="mt-2 text-xs text-stone-600">
                      Note: {loan.notes}
                    </p>
                  )}
                  <AutomationActivityBadge
                    event={loan.lastAutomationEvent}
                    timestamp={loan.lastAutomationAt}
                  />
                </div>
              ))
            )}
          </section>
        )}

        {activeTab === "incoming" && (
          <section className="space-y-3">
            {incomingRequests === undefined ? (
              <p className="text-sm text-stone-500">
                Loading incoming requests...
              </p>
            ) : incomingRequests.length === 0 ? (
              <div className="rounded-xl border border-dashed border-stone-300 bg-white p-8 text-center text-sm text-stone-500">
                No incoming borrow requests yet.
              </div>
            ) : (
              incomingRequests.map((loan) => (
                <div
                  key={loan._id}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-stone-200 bg-white p-4 sm:flex-row sm:items-center"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold text-stone-900">
                        {loan.toolName}
                      </h3>
                      <StatusBadge status={loan.status} />
                    </div>
                    <p className="mt-1 text-xs text-stone-500">
                      Borrower: {loan.borrowerName} · {loan.startDate} to{" "}
                      {loan.endDate}
                    </p>
                    {loan.notes && (
                      <p className="mt-1 text-xs text-stone-600">
                        Note: {loan.notes}
                      </p>
                    )}
                    <AutomationActivityBadge
                      event={loan.lastAutomationEvent}
                      timestamp={loan.lastAutomationAt}
                    />
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {loan.status === "pending" && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            void runAction(() =>
                              approveRequest({ loanId: loan._id })
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 cursor-pointer"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void runAction(() =>
                              declineRequest({ loanId: loan._id })
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" />
                          Decline
                        </button>
                      </>
                    )}
                    {loan.status === "approved" && (
                      <button
                        type="button"
                        onClick={() =>
                          void runAction(() =>
                            markReturned({ loanId: loan._id })
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-stone-800 cursor-pointer"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Mark Returned
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </section>
        )}

        {activeTab === "admin" && isAdmin && (
          <section className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-stone-200 bg-white p-5">
              <h2 className="text-base font-semibold text-stone-900">
                Lender Trust Management
              </h2>
              <p className="mt-1 text-xs text-stone-500">
                Grant or revoke the Trusted Lender badge.
              </p>
              <div className="mt-4 space-y-2.5">
                {allUsers?.map((u) => (
                  <div
                    key={u._id}
                    className="flex items-center justify-between rounded-lg border border-stone-100 p-3"
                  >
                    <div>
                      <p className="text-sm font-medium text-stone-900">
                        {u.name}
                      </p>
                      <p className="text-xs text-stone-500">
                        {u.email || "No email"} · {u.role}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void runAction(() =>
                          setTrustedLender({
                            userId: u._id,
                            isTrustedLender: !u.isTrustedLender,
                          })
                        )
                      }
                      className={`rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer ${
                        u.isTrustedLender
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          : "border border-stone-300 text-stone-700 hover:bg-stone-50"
                      }`}
                    >
                      {u.isTrustedLender ? "Trusted Lender ✓" : "Mark Trusted"}
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-stone-200 bg-white p-5">
              <h2 className="text-base font-semibold text-stone-900">
                All Platform Loans
              </h2>
              <p className="mt-1 text-xs text-stone-500">
                Admin-only audit view across all lenders and borrowers.
              </p>
              <div className="mt-4 space-y-2.5">
                {allLoans?.map((loan) => (
                  <div
                    key={loan._id}
                    className="rounded-lg border border-stone-100 p-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium text-stone-900">
                        {loan.toolName}
                      </span>
                      <StatusBadge status={loan.status} />
                    </div>
                    <p className="mt-1 text-xs text-stone-500">
                      {loan.borrowerName} ← {loan.ownerName} · {loan.startDate}{" "}
                      to {loan.endDate}
                    </p>
                    <AutomationActivityBadge
                      event={loan.lastAutomationEvent}
                      timestamp={loan.lastAutomationAt}
                    />
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}
      </main>

      {showCreateModal && (
        <ToolFormModal
          title="List a Tool"
          onClose={() => setShowCreateModal(false)}
          onSubmit={async (values) => {
            await createTool(values);
          }}
        />
      )}

      {editingTool && (
        <ToolFormModal
          title="Edit Tool"
          initialValues={editingTool}
          onClose={() => setEditingTool(null)}
          onSubmit={async (values) => {
            await updateTool({ toolId: editingTool._id, ...values });
          }}
        />
      )}

      {borrowingTool && (
        <BorrowRequestModal
          toolName={borrowingTool.name}
          onClose={() => setBorrowingTool(null)}
          onSubmit={async (values) => {
            await createRequest({ toolId: borrowingTool._id, ...values });
          }}
        />
      )}
    </div>
  );
}
