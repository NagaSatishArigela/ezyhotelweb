export default function HotelDetailLoading() {
  return (
    <main className="mx-auto w-full max-w-page px-8 pt-6 pb-16 max-[640px]:px-5" aria-busy="true">
      <p className="sr-only" role="status">
        Loading the hotel
      </p>
      <div className="h-6 w-32 rounded bg-sunk" />
      <div className="mt-4 grid animate-pulse grid-cols-[2fr_1fr] gap-2 max-[640px]:grid-cols-1">
        <div className="aspect-[16/9] rounded-lg bg-sunk" />
        <div className="grid gap-2 max-[640px]:hidden">
          <div className="rounded-lg bg-sunk" />
          <div className="rounded-lg bg-sunk" />
        </div>
      </div>
      <div className="mt-6 grid animate-pulse grid-cols-[minmax(0,1fr)_340px] gap-12 max-[999px]:grid-cols-1">
        <div className="space-y-3">
          <div className="h-9 w-2/3 rounded bg-sunk" />
          <div className="h-4 w-1/2 rounded bg-sunk" />
          <div className="mt-8 h-7 w-1/3 rounded bg-sunk" />
          <div className="h-[52px] rounded bg-sunk" />
          <div className="h-[60px] rounded bg-sunk" />
        </div>
        <div className="h-56 rounded-lg bg-sunk max-[999px]:hidden" />
      </div>
    </main>
  );
}
