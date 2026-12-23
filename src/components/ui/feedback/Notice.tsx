import React from "react";

interface NoticeProps {
  title: string;
  body?: string;
  /** One primary next step — an empty state without a way out is a dead end. */
  action?: React.ReactNode;
}

/**
 * The single treatment for "there is nothing here" and "that didn't work":
 * say what happened, then offer the way forward. A framed cell, like every
 * other container in the film-strip world.
 */
const Notice: React.FC<NoticeProps> = ({ title, body, action }) => (
  <div className="rounded-[2px] border-2 border-ink bg-cell px-6 py-10 text-center">
    <p className="font-display text-base uppercase leading-tight tracking-[-0.01em] text-ink">
      {title}
    </p>
    {body && (
      <p className="mx-auto mt-2 max-w-md text-sm text-ink-2">{body}</p>
    )}
    {action && <div className="mt-5 flex flex-wrap justify-center gap-3">{action}</div>}
  </div>
);

export default Notice;
