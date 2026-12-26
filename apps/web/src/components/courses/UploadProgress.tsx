"use client";

import { AlertCircle, FileSpreadsheet, FileText, Loader2, PauseCircle } from "lucide-react";
import {
  cancelUpload,
  describeImages,
  retryUpload,
  useUploadJobs,
  useUploadLeaveWarning,
  type UploadJob,
} from "@/lib/upload-jobs";
import type { CourseDocumentItem } from "@/lib/mock-data";
import { cn } from "@/lib/utils";

/** Current step and percentage. Screen readers get step changes from UploadAnnouncer instead. */
export function UploadJobProgress({ job }: { job: UploadJob }) {
  const failed = job.phase === "failed";
  const paused = job.phase === "paused";
  const Icon = failed ? AlertCircle : paused ? PauseCircle : Loader2;
  return (
    <div className="mt-1.5 max-w-[26rem]">
      <p
        className={cn(
          "flex items-start gap-1.5 text-[0.8125rem] font-medium",
          failed ? "text-[#991B1B]" : paused ? "text-[#92400E]" : "text-[#0B5D6B]"
        )}
      >
        <Icon
          aria-hidden="true"
          className={cn(
            "mt-0.5 h-3.5 w-3.5 shrink-0",
            !failed && !paused && "motion-safe:animate-spin"
          )}
        />
        <span>{job.label}</span>
      </p>
      {!failed && !paused && (
        <div
          role="progressbar"
          aria-label={`${job.title}: ${job.phase === "uploading" ? "upload" : job.phase === "reading" ? "reading slides" : "image descriptions"}`}
          aria-valuemin={0}
          aria-valuemax={100}
          {...(job.percent !== null ? { "aria-valuenow": job.percent } : {})}
          className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[#DCE4E6]"
        >
          <div
            className={cn(
              "h-full rounded-full bg-[#0B5D6B] transition-[width] duration-300 motion-reduce:transition-none",
              job.percent === null && "w-1/3 motion-safe:animate-pulse"
            )}
            style={job.percent !== null ? { width: `${job.percent}%` } : undefined}
          />
        </div>
      )}
    </div>
  );
}

/** Decks of this course that are still being uploaded or read, above the finished ones. */
export function UploadingDecks({ courseId }: { courseId: string }) {
  const { jobs } = useUploadJobs();
  const active = jobs.filter((job) => job.courseId === courseId && !job.ready);
  if (active.length === 0) return null;

  return (
    <section
      aria-label="Decks being uploaded"
      className="mt-5 rounded-[16px] border border-[#0B5D6B]/25 bg-white"
    >
      <ul role="list" className="divide-y divide-[#ECEAE4]">
        {active.map((job) => {
          const Icon = job.fileType === "pptx" ? FileSpreadsheet : FileText;
          return (
            <li
              key={job.id}
              className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"
            >
              <div className="flex min-w-0 flex-1 items-start gap-3">
                <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] bg-[#E6F2F4] text-[#0B5D6B]">
                  <Icon aria-hidden="true" className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[0.9375rem] font-bold leading-[1.35] text-[#16181A]">
                    {job.title}
                  </p>
                  <UploadJobProgress job={job} />
                </div>
              </div>
              <div className="flex items-center gap-2">
                {job.phase === "failed" && (
                  <button
                    type="button"
                    onClick={() => retryUpload(job.id)}
                    aria-label={`Try uploading ${job.title} again`}
                    className="min-h-[2.5rem] cursor-pointer rounded-[9px] bg-[#0B5D6B] px-3.5 py-1.5 text-[0.8125rem] font-semibold text-white hover:bg-[#084853]"
                  >
                    Try again
                  </button>
                )}
                {(job.phase === "failed" || job.phase === "uploading") && (
                  <button
                    type="button"
                    onClick={() => cancelUpload(job.id)}
                    aria-label={
                      job.phase === "failed"
                        ? `Dismiss failed upload of ${job.title}`
                        : `Cancel upload of ${job.title}`
                    }
                    className="min-h-[2.5rem] cursor-pointer rounded-[9px] border border-[#D4D1C9] bg-white px-3.5 py-1.5 text-[0.8125rem] font-semibold text-[#16181A] hover:border-[#0B5D6B] hover:bg-[#F7F5F0]"
                  >
                    {job.phase === "failed" ? "Dismiss" : "Cancel"}
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Mounted once in the workspace layout so announcements survive page changes. */
export function UploadAnnouncer() {
  const { announcement } = useUploadJobs();
  useUploadLeaveWarning();
  return (
    <p role="status" className="sr-only">
      {announcement}
    </p>
  );
}

/** A saved deck's image descriptions: progress while they are written, or a way to continue. */
export function DeckImageDrafts({ doc }: { doc: CourseDocumentItem }) {
  const { jobs } = useUploadJobs();
  const job = jobs.find((j) => j.id === doc.id);
  const drafts = doc.imageDrafts;
  const missing = drafts ? drafts.total - drafts.done + drafts.failed : 0;
  const isRunning = job !== undefined && job.phase !== "paused";
  if (!drafts || (!job && missing === 0)) return null;

  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[#0B5D6B]/25 bg-[#F3F8F9] px-4 py-3">
      <div className="min-w-0 flex-1">
        {job ? (
          <UploadJobProgress job={job} />
        ) : (
          <p className="text-[0.875rem] font-medium text-[#16181A]">
            {missing} {missing === 1 ? "image has" : "images have"} no AI description yet.
          </p>
        )}
      </div>
      {!isRunning && missing > 0 && (
        <button
          type="button"
          onClick={() =>
            void describeImages({
              id: doc.id,
              courseId: doc.courseId,
              title: doc.title,
              fileType: doc.fileType,
              drafts,
              retryFailed: true,
            })
          }
          className="min-h-[2.5rem] cursor-pointer rounded-[9px] border border-[#0B5D6B]/40 bg-white px-3.5 py-1.5 text-[0.8125rem] font-semibold text-[#0B5D6B] hover:bg-[#E6F2F4]"
        >
          Draft missing descriptions
        </button>
      )}
    </div>
  );
}
