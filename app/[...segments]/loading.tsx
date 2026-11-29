export default function LoadingPortalRoute() {
  return (
    <main
      className="flex min-h-[65vh] flex-col gap-6 px-4 py-4 pb-24 md:px-6 md:py-6 md:pb-8 xl:p-8"
      aria-busy="true"
      aria-label="Chargement de la page"
    >
      <div className="animate-pulse">
        <div className="h-3 w-28 rounded bg-[#e5e9f1]" />
        <div className="mt-3 h-8 w-64 max-w-full rounded bg-[#e5e9f1]" />
        <div className="mt-3 h-3 w-[420px] max-w-full rounded bg-[#e5e9f1]" />
      </div>
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        {[0, 1, 2, 3].map((item) => (
          <div key={item} className="h-[114px] animate-pulse rounded-xl border border-[#e5e9f1] bg-white p-5">
            <div className="h-3 w-24 rounded bg-[#e5e9f1]" />
            <div className="mt-5 h-7 w-20 rounded bg-[#e5e9f1]" />
            <div className="mt-3 h-2.5 w-32 rounded bg-[#e5e9f1]" />
          </div>
        ))}
      </div>
      <div className="h-64 animate-pulse rounded-xl border border-[#e5e9f1] bg-white" />
    </main>
  );
}
