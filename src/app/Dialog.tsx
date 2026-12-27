import { useRef, useEffect, useLayoutEffect, type ReactNode } from "react";
import { X } from "lucide-react";
export function Dialog({
  title,
  children,
  locked,
  tone,
  close,
}: {
  locked?: boolean;
  title: string;
  children: ReactNode;
  tone?: "warning";
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    if (ref.current) ref.current.scrollTop = 0;
  }, [title]);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      data-tone={tone}
      onCancel={e => { e.preventDefault(); if (!locked) close(); }}
      onClick={(e) => {
        if (!locked && e.target === e.currentTarget) close();
      }}
    >
      <div className="dialog-head">
        <h2>{title}</h2>
        {!locked && <button aria-label="Close dialog" onClick={close}>
          <X size={18} />
        </button>}
      </div>
      {children}
    </dialog>
  );
}
