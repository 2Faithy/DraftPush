
import { UserButton } from "@clerk/nextjs";
import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";

import ConnectDriveButton from "@/components/dashboard/ConnectDriveButton";
import ConnectLinkedInButton from "@/components/dashboard/ConnectLinkedInButton";
import TestCaptionButton from "@/components/dashboard/TestCaptionButton";
import PostToLinkedInButton from "@/components/dashboard/PostToLinkedInButton";
import ScanDriveButton from "@/components/dashboard/ScanDriveButton";
import ApprovePlatformButton from "@/components/dashboard/ApprovePlatformButton";
import ConnectFacebookButton from "@/components/dashboard/ConnectFacebookButton";
import FacebookPageSelector from "@/components/dashboard/FacebookPageSelector";
import PostToFacebookButton from "@/components/dashboard/PostToFacebookButton";

const dateFormatter = new Intl.DateTimeFormat("en-NG", {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
  timeZone: "Africa/Lagos",
});

export default async function DashboardPage() {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");

  const user = await prisma.user.findUnique({
    where: { clerkId: userId },
    include: {
      drafts: {
        include: { platforms: true },
        orderBy: { createdAt: "desc" },
      },
    },
  });

  const drafts = user?.drafts ?? [];
  const driveConnected = !!user?.googleAccessToken;
  const linkedinConnected = !!user?.linkedinAccessToken;
  const facebookConnected = !!user?.facebookUserAccessToken;
  const facebookPageName = user?.facebookPageName ?? null;

  const detectedCount = drafts.filter(
    (draft) => draft.status === "DETECTED"
  ).length;

  const publishedCount = drafts.filter(
    (draft) => draft.status === "PUBLISHED"
  ).length;

  const activeCount = drafts.filter(
    (draft) =>
      ["AI_GENERATED", "APPROVED", "SCHEDULED"].includes(draft.status)
  ).length;

  return (
    <main className="min-h-screen bg-[#F5F6FA] text-[#172033]">
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">

        {/* Header */}
        <header className="mb-8 flex items-center justify-between rounded-2xl border border-[#E8EAF1] bg-white px-5 py-4 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#252B55] text-lg font-bold text-white">
              D
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-[#172033]">
                DraftPush
              </h1>
              <p className="text-xs text-[#8991A5]">
                Your content, organised and ready.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden text-sm text-[#778096] sm:block">
              Workspace
            </span>
            <UserButton />
          </div>
        </header>

        {/* Welcome */}
        <section className="mb-7 overflow-hidden rounded-2xl bg-gradient-to-r from-[#22294F] to-[#414B83] px-6 py-7 text-white shadow-sm sm:px-8">
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-indigo-200">
            Content workspace
          </p>
          <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
            <div>
              <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
                Your content at a glance.
              </h2>
              <p className="mt-2 max-w-xl text-sm leading-6 text-indigo-100">
                Connect your platforms, discover Google Docs drafts,
                generate captions and manage your publishing workflow.
              </p>
            </div>
            <div className="rounded-xl border border-white/15 bg-white/10 px-4 py-3">
              <p className="text-xs text-indigo-100">Total drafts</p>
              <p className="text-3xl font-bold">{drafts.length}</p>
            </div>
          </div>
        </section>

        {/* Statistics */}
        <section className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-3">
          {[
            {
              label: "New drafts",
              value: detectedCount,
              detail: "Awaiting caption generation",
              icon: "✦",
              color: "text-indigo-600",
              bg: "bg-indigo-50",
            },
            {
              label: "In progress",
              value: activeCount,
              detail: "Generated, approved or scheduled",
              icon: "◷",
              color: "text-amber-600",
              bg: "bg-amber-50",
            },
            {
              label: "Published",
              value: publishedCount,
              detail: "Successfully published",
              icon: "✓",
              color: "text-emerald-600",
              bg: "bg-emerald-50",
            },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-2xl border border-[#E8EAF1] bg-white p-5 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-[#788198]">
                  {stat.label}
                </p>
                <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${stat.bg} ${stat.color}`}>
                  {stat.icon}
                </span>
              </div>
              <p className="mt-3 text-3xl font-bold text-[#172033]">
                {stat.value}
              </p>
              <p className="mt-1 text-xs text-[#9299AA]">
                {stat.detail}
              </p>
            </div>
          ))}
        </section>

        {/* Integrations */}
        <section className="mb-9">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-[#172033]">
                Connected accounts
              </h2>
              <p className="mt-1 text-sm text-[#8991A5]">
                Manage the services powering your workflow.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">

            {/* Google Drive */}
            <div className="rounded-2xl border border-[#E8EAF1] bg-white p-5 shadow-sm">
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F1F4FF] text-lg font-bold text-[#5365B4]">
                    G
                  </div>
                  <div>
                    <h3 className="font-semibold text-[#263047]">
                      Google Drive
                    </h3>
                    <p className="text-xs text-[#9299AA]">
                      Draft source
                    </p>
                  </div>
                </div>
                <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${driveConnected ? "bg-emerald-50 text-emerald-700" : "bg-gray-100 text-gray-500"}`}>
                  {driveConnected ? "Connected" : "Not connected"}
                </span>
              </div>

              {driveConnected ? (
                <ScanDriveButton />
              ) : (
                <ConnectDriveButton />
              )}
            </div>

            {/* LinkedIn */}
            <div className="rounded-2xl border border-[#E8EAF1] bg-white p-5 shadow-sm">
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EAF3FB] text-lg font-bold text-[#1769AA]">
                    in
                  </div>
                  <div>
                    <h3 className="font-semibold text-[#263047]">
                      LinkedIn
                    </h3>
                    <p className="text-xs text-[#9299AA]">
                      Professional network
                    </p>
                  </div>
                </div>
                <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${linkedinConnected ? "bg-emerald-50 text-emerald-700" : "bg-gray-100 text-gray-500"}`}>
                  {linkedinConnected ? "Connected" : "Not connected"}
                </span>
              </div>

              <ConnectLinkedInButton
                label={linkedinConnected ? "Reconnect LinkedIn" : "Connect LinkedIn"}
              />
            </div>

            {/* Facebook */}
            <div className="rounded-2xl border border-[#E8EAF1] bg-white p-5 shadow-sm">
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EEF3FF] text-lg font-bold text-[#3566C8]">
                    f
                  </div>
                  <div>
                    <h3 className="font-semibold text-[#263047]">
                      Facebook Pages
                    </h3>
                    <p className="text-xs text-[#9299AA]">
                      Page publishing
                    </p>
                  </div>
                </div>
                <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${facebookConnected ? "bg-emerald-50 text-emerald-700" : "bg-gray-100 text-gray-500"}`}>
                  {facebookConnected ? "Connected" : "Not connected"}
                </span>
              </div>

              {facebookConnected ? (
                <div className="space-y-3">
                  <FacebookPageSelector selectedPageName={facebookPageName} />
                  <ConnectFacebookButton label="Reconnect Facebook" />
                </div>
              ) : (
                <ConnectFacebookButton />
              )}
            </div>
          </div>
        </section>

        {/* Drafts */}
        <section>
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold tracking-tight text-[#172033]">
                Your drafts
              </h2>
              <p className="mt-1 text-sm text-[#8991A5]">
                Recently discovered content appears first.
              </p>
            </div>
            <span className="rounded-full bg-white px-3 py-1.5 text-xs font-medium text-[#69738C] shadow-sm ring-1 ring-[#E8EAF1]">
              {drafts.length} {drafts.length === 1 ? "draft" : "drafts"}
            </span>
          </div>

          {drafts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#D9DDEA] bg-white px-6 py-14 text-center">
              <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 text-2xl text-indigo-600">
                ✦
              </div>
              <h3 className="font-semibold text-[#263047]">
                Your workspace is ready
              </h3>
              <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-[#8991A5]">
                Add a ready-to-publish document to Google Drive,
                then scan to bring it into DraftPush.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              {drafts.map((draft) => {
                const platform = draft.targetPlatform?.toLowerCase();
                const statusStyles: Record<string, string> = {
                  DETECTED: "bg-indigo-50 text-indigo-700",
                  AI_GENERATED: "bg-blue-50 text-blue-700",
                  APPROVED: "bg-emerald-50 text-emerald-700",
                  SCHEDULED: "bg-violet-50 text-violet-700",
                  PUBLISHED: "bg-green-50 text-green-700",
                  FAILED: "bg-red-50 text-red-700",
                };

                return (
                  <article
                    key={draft.id}
                    className="rounded-2xl border border-[#E8EAF1] bg-white p-5 shadow-sm transition hover:border-[#CDD3E6] hover:shadow-md sm:p-6"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="mb-2 flex flex-wrap items-center gap-2">
                          {platform && (
                            <span className="rounded-md bg-[#F0F1F8] px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[#515B88]">
                              {platform}
                            </span>
                          )}
                          <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${statusStyles[draft.status] ?? "bg-gray-100 text-gray-600"}`}>
                            {draft.status.replace("_", " ")}
                          </span>
                        </div>
                        <h3 className="break-words text-base font-bold leading-6 text-[#202A40]">
                          {draft.postTitle}
                        </h3>
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-y border-[#F0F1F5] py-3 text-xs text-[#788198]">
                      <span>
                        <span className="mr-1.5 text-[#5365B4]">◷</span>
                        {dateFormatter.format(new Date(draft.publishDate))}
                      </span>
                      <span>
                        Added {new Date(draft.createdAt).toLocaleDateString("en-NG", {
                          day: "numeric",
                          month: "short",
                          timeZone: "Africa/Lagos",
                        })}
                      </span>
                    </div>

                    {draft.userCaption && (
                      <p className="mt-3 line-clamp-2 text-sm leading-6 text-[#788198]">
                        {draft.userCaption}
                      </p>
                    )}

                    {draft.platforms.length === 0 && (
                      <div className="mt-4">
                        <TestCaptionButton draftId={draft.id} />
                      </div>
                    )}

                    {draft.platforms.length > 0 && (
                      <div className="mt-4 space-y-3">
                        {draft.platforms.map((p) => (
                          <div
                            key={p.id}
                            className="rounded-xl bg-[#F7F8FC] p-4"
                          >
                            <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-[#77809A]">
                              {p.name} caption
                            </p>
                            <p className="whitespace-pre-wrap text-sm leading-6 text-[#45506A]">
                              {p.caption}
                            </p>
                            {p.hashtags && (
                              <p className="mt-2 text-xs leading-5 text-[#566CB4]">
                                {p.hashtags}
                              </p>
                            )}

                            {p.name === "linkedin" &&
                              linkedinConnected &&
                              !p.publishedAt && (
                                <div className="mt-3">
                                  <ApprovePlatformButton
                                    platformId={p.id}
                                    approved={p.approved}
                                    platformLabel="LinkedIn"
                                  />
                                  {p.approved && (
                                    <PostToLinkedInButton platformId={p.id} />
                                  )}
                                </div>
                              )}

                            {p.name === "facebook" &&
                              facebookConnected &&
                              !!user?.facebookPageId &&
                              !p.publishedAt && (
                                <div className="mt-3">
                                  <ApprovePlatformButton
                                    platformId={p.id}
                                    approved={p.approved}
                                    platformLabel="Facebook"
                                  />
                                  {p.approved && (
                                    <PostToFacebookButton platformId={p.id} />
                                  )}
                                </div>
                              )}

                            {p.publishedAt && (
                              <p className="mt-3 text-xs font-medium text-emerald-700">
                                Published {new Date(p.publishedAt).toLocaleDateString("en-NG")}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <footer className="mt-10 border-t border-[#E5E8F0] py-6 text-center text-xs text-[#9AA1B2]">
          DraftPush · Your content workflow, simplified.
        </footer>
      </div>
    </main>
  );
}
