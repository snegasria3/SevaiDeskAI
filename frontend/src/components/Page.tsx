import type { ReactNode } from "react";
import { useWorkspace } from "../lib/workspace";
import { Info } from "./Info";

/** The frame every page shares: a top bar, then content on the same two edges. */
export function Page({
  title,
  info,
  before,
  after,
  actions,
  children,
}: {
  title: string;
  info?: string;
  before?: ReactNode;
  after?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const { L } = useWorkspace();
  return (
    <>
      <header className="top">
        {before}
        <h1>{title}</h1>
        {info && <Info>{info}</Info>}
        {after}
        {actions && <div className="top-actions">{actions}</div>}
      </header>
      <div className="content">
        {children}
        <footer className="foot">
          {L("Not a government website.", "இது அரசு இணையதளம் அல்ல.")}
        </footer>
      </div>
    </>
  );
}
