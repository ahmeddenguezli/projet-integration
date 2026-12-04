"use client";

export function Dialog({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#152449]/45 p-4" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="workspace-dialog-title"
        className="w-full max-w-lg rounded-xl border border-[#e5e9f1] bg-white p-5 shadow-xl"
      >
        <div className="mb-4 flex items-start gap-3">
          <h2 id="workspace-dialog-title" className="flex-1 text-[16px] font-semibold">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Fermer" className="rounded-md px-2 py-1 text-[18px] leading-none text-[#738099] hover:bg-[#f3f5fa]">×</button>
        </div>
        {children}
      </section>
    </div>
  );
}
