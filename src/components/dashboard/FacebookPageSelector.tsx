
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

interface FacebookPage {
  id: string;
  name: string;
  tasks: string[];
}

export default function FacebookPageSelector({
  selectedPageName,
}: {
  selectedPageName: string | null;
}) {
  const [pages, setPages] = useState<FacebookPage[]>([]);
  const [selectedPageId, setSelectedPageId] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  useEffect(() => {
    async function loadPages() {
      try {
        const response = await fetch("/api/facebook/pages", {
          cache: "no-store",
        });
        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || "Unable to load Facebook Pages");
        }

        setPages(data.pages || []);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Unable to load Pages"
        );
      } finally {
        setLoading(false);
      }
    }

    loadPages();
  }, []);

  async function selectPage() {
    if (!selectedPageId) return;

    setSaving(true);
    setError(null);

    try {
      const response = await fetch("/api/facebook/select", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pageId: selectedPageId }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to select Facebook Page");
      }

      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to select Page"
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <p className="text-sm text-gray-500">Loading your Pages...</p>;
  }

  return (
    <div className="space-y-3">
      {selectedPageName && (
        <p className="text-sm text-green-600">
          Publishing Page: {selectedPageName}
        </p>
      )}

      {pages.length === 0 ? (
        <p className="text-sm text-gray-500">
          No Facebook Pages were found for this account.
        </p>
      ) : (
        <div className="flex flex-wrap gap-2">
          <select
            value={selectedPageId}
            onChange={(event) => setSelectedPageId(event.target.value)}
            className="min-w-0 flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm"
          >
            <option value="">Choose a Facebook Page</option>
            {pages.map((page) => (
              <option key={page.id} value={page.id}>
                {page.name}
              </option>
            ))}
          </select>

          <button
            onClick={selectPage}
            disabled={!selectedPageId || saving}
            className="bg-[#1877F2] text-white px-4 py-2 rounded-lg text-sm font-medium disabled:opacity-50"
          >
            {saving ? "Saving..." : "Use this Page"}
          </button>
        </div>
      )}

      {error && <p className="text-xs text-red-500">{error}</p>}
    </div>
  );
}
