import Image from "next/image";

/**
 * One large photo and two small ones, like the design. More photos open
 * under "See all photos", with no script needed.
 */
export function HotelPhotos({ images, name }: { images: string[]; name: string }) {
  if (images.length === 0) return null;
  const [main, ...rest] = images;
  const side = rest.slice(0, 2);
  const more = rest.slice(2);
  return (
    <div>
      <div
        className={
          side.length
            ? "grid grid-cols-[2fr_1fr] grid-rows-2 gap-2 max-[640px]:grid-cols-2 max-[640px]:grid-rows-[auto_auto]"
            : "grid"
        }
      >
        <div className="relative row-span-2 aspect-[16/9] overflow-hidden rounded-lg max-[640px]:col-span-2 max-[640px]:row-span-1 max-[640px]:aspect-[3/2]">
          <Image src={main} alt={`${name}, main photo`} fill priority sizes="(max-width: 1000px) 100vw, 760px" className="object-cover" />
        </div>
        {side.map((src, i) => (
          <div key={src} className="relative overflow-hidden rounded-lg max-[640px]:aspect-[3/2]">
            <Image src={src} alt={`${name}, photo ${i + 2}`} fill sizes="(max-width: 640px) 50vw, 380px" className="object-cover" />
          </div>
        ))}
      </div>
      {more.length > 0 && (
        <details className="mt-2">
          <summary className="inline-flex min-h-target-min cursor-pointer items-center font-semibold text-ink underline underline-offset-4">
            See all {images.length} photos
          </summary>
          <div className="mt-2 grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-2">
            {more.map((src, i) => (
              <div key={src} className="relative aspect-[3/2] overflow-hidden rounded-md">
                <Image src={src} alt={`${name}, photo ${i + 4}`} fill sizes="300px" className="object-cover" />
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
