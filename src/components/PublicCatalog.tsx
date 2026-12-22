"use client";

import { useQuery } from "convex/react";
import { SignInButton } from "@clerk/nextjs";
import { Wrench, ShieldCheck, ArrowRight } from "lucide-react";
import { api } from "@convex/_generated/api";
import { formatCategoryLabel } from "@/lib/constants";

export interface PublicToolItem {
  _id: string;
  name: string;
  category: string;
}

export function PublicToolList({
  tools,
}: {
  tools: PublicToolItem[] | undefined;
}) {
  if (tools === undefined) {
    return (
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {[1, 2, 3].map((idx) => (
          <div
            key={idx}
            className="h-24 animate-pulse rounded-xl border border-stone-200 bg-white p-4"
          />
        ))}
      </div>
    );
  }

  if (tools.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-stone-300 bg-white p-8 text-center">
        <p className="text-sm font-medium text-stone-700">
          No tools are currently listed as available.
        </p>
        <p className="mt-1 text-xs text-stone-500">
          Sign in to list the first tool in your neighborhood.
        </p>
      </div>
    );
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {tools.map((tool) => (
        <article
          key={tool._id}
          className="flex flex-col justify-between rounded-xl border border-stone-200 bg-white p-4 shadow-xs transition hover:border-stone-300"
        >
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-medium text-stone-900">{tool.name}</h3>
            <span className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
              {formatCategoryLabel(tool.category)}
            </span>
          </div>
          <p className="mt-3 text-xs text-stone-500">Available to borrow</p>
        </article>
      ))}
    </div>
  );
}

export function PublicCatalog() {
  const publicTools = useQuery(api.tools.listPublicTools);

  return (
    <div className="min-h-screen bg-stone-50">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-600 text-white">
              <Wrench className="h-5 w-5" />
            </div>
            <div>
              <span className="text-lg font-bold tracking-tight text-stone-900">
                LendLoop
              </span>
              <p className="text-xs text-stone-500">
                Borrow what you need. Lend what you don&apos;t.
              </p>
            </div>
          </div>

          <SignInButton mode="modal">
            <button
              type="button"
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white shadow-xs transition hover:bg-emerald-700 cursor-pointer"
            >
              Sign in to lend or borrow
              <ArrowRight className="h-4 w-4" />
            </button>
          </SignInButton>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
        <section className="mb-8 rounded-2xl border border-stone-200 bg-white p-6 shadow-xs sm:p-8">
          <div className="max-w-2xl">
            <h1 className="text-2xl font-bold tracking-tight text-stone-900 sm:text-3xl">
              Borrow what you need. Lend what you don&apos;t.
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-stone-600 sm:text-base">
              LendLoop is a neighborhood tool-sharing library. Browse available
              tools below, then sign in to view full details, request dates, or
              list tools of your own.
            </p>
            <div className="mt-4 flex items-center gap-2 text-xs text-stone-500">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              <span>
                Privacy-first: public listings show only tool name and category.
                Owner details are hidden until you sign in.
              </span>
            </div>
          </div>
        </section>

        <section aria-labelledby="available-tools-heading">
          <div className="mb-4 flex items-center justify-between">
            <h2
              id="available-tools-heading"
              className="text-base font-semibold text-stone-900"
            >
              Currently Available Tools
            </h2>
            {publicTools && (
              <span className="text-xs text-stone-500">
                {publicTools.length} available
              </span>
            )}
          </div>
          <PublicToolList tools={publicTools} />
        </section>
      </main>
    </div>
  );
}
