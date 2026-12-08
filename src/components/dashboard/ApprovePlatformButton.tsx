
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

interface ApprovePlatformButtonProps {
  platformId: string;
  approved: boolean;
  platformLabel?: string;
}

export default function ApprovePlatformButton({
  platformId,
  approved: initialApproved,
  platformLabel = "LinkedIn",
}: ApprovePlatformButtonProps) {
  const [approved, setApproved] = useState(initialApproved);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  async function handleApproval() {
    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/drafts/approval", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          platformId,
          approved: !approved,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Unable to update approval");
      }

      setApproved(data.approved);
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong"
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mt-3">
      <button
        onClick={handleApproval}
        disabled={loading}
        className={`text-xs px-3 py-1.5 rounded font-medium transition disabled:opacity-50 ${
          approved
            ? "bg-gray-200 text-gray-700 hover:bg-gray-300"
            : "bg-emerald-600 text-white hover:bg-emerald-700"
        }`}
      >
        {loading
          ? "Saving..."
          : approved
            ? "Revoke approval"
            : "Approve caption"}
      </button>

      {approved && (
        <p className="text-xs text-green-600 mt-2">
          Caption approved for {platformLabel} publishing
        </p>
      )}

      {error && (
        <p className="text-xs text-red-500 mt-2">{error}</p>
      )}
    </div>
  );
}
