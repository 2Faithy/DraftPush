"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function ApproveDraftButton({
  draftId,
}: {
  draftId: string;
}) {
  const [content, setContent] = useState<string | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [approving, setApproving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [approved, setApproved] = useState(false);
  const router = useRouter();

  async function loadPreview() {
    setLoadingPreview(true);
    setError(null);

    try {
      const res = await fetch(`/api/drafts/${draftId}/preview`);
      const data = await res.json();

      if (!res.ok) throw new Error(data.error || "Unable to load document.");

      setContent(data.content);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoadingPreview(false);
    }
  }

  async function approvePost() {
    setApproving(true);
    setError(null);

    try {
      const res = await fetch("/api/drafts/approval", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ draftId }),
      });

      const data = await res.json();

      if (!res.ok) throw new Error(data.error || "Unable to approve post.");

      setApproved(true);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setApproving(false);
    }
  }

  return (
    <div className="mt-4">
      {!content ? (
        <button
          onClick={loadPreview}
          disabled={loadingPreview}
          className="rounded-lg bg-[#252B55] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#414B83] disabled:opacity-50"
        >
          {loadingPreview ? "Loading document..." : "Preview original post"}
        </button>
      ) : (
        <div className="space-y-3">
          <div className="rounded-xl border border-[#E3E7F0] bg-[#F7F8FC] p-4">
            <p className="mb-2 text-xs font-bold uppercase tracking-wider text-[#77809A]">
              Original Google Docs content
            </p>
            <div className="max-h-72 overflow-y-auto whitespace-pre-wrap break-words text-sm leading-6 text-[#45506A]">
              {content}
            </div>
          </div>

          {!approved && (
            <button
              onClick={approvePost}
              disabled={approving}
              className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
            >
              {approving ? "Approving..." : "Approve post"}
            </button>
          )}

          {approved && (
            <p className="text-sm font-medium text-emerald-700">
              Post approved for automatic scheduled publishing.
            </p>
          )}
        </div>
      )}

      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
    </div>
  );
}
