/** Shown while the server reads hotels and their free times. */
export default function HotelsLoading() {
  return (
    <main className="mx-auto w-full max-w-page px-8 pt-8 max-[640px]:px-5" aria-busy="true">
      <p role="status" className="sr-only">
        Finding hotels
      </p>
      <div className="h-9 w-72 max-w-full animate-pulse rounded-md bg-sunk" />
      <div className="mt-3 h-5 w-96 max-w-full animate-pulse rounded-md bg-sunk" />
      <div className="mt-6 h-32 animate-pulse rounded-lg bg-sunk" />
      <ul className="mt-6 grid grid-cols-4 gap-6 max-[1199px]:grid-cols-3 max-[999px]:grid-cols-2 max-[640px]:grid-cols-1" aria-hidden="true">
        {Array.from({ length: 8 }, (_, i) => (
          <li key={i} className="max-[640px]:grid max-[640px]:grid-cols-[124px_1fr] max-[640px]:gap-3.5">
            <div className="aspect-[4/3] animate-pulse rounded-lg bg-sunk max-[640px]:aspect-auto max-[640px]:h-[124px]" />
            <div className="mt-3 space-y-2 max-[640px]:mt-0">
              <div className="h-5 w-3/4 animate-pulse rounded bg-sunk" />
              <div className="h-4 w-1/2 animate-pulse rounded bg-sunk" />
              <div className="h-2 w-full animate-pulse rounded bg-sunk" />
              <div className="h-6 w-1/3 animate-pulse rounded bg-sunk" />
            </div>
          </li>
        ))}
      </ul>
    </main>
  );
}
