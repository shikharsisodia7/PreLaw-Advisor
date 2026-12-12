import Image, { type StaticImageData } from "next/image";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * An editorial row: a photograph beside a block of text, alternating sides down the page. The
 * photograph is square-cornered and fills its column; the text column carries the heading,
 * the story and the actions.
 */
export function EditorialRow({
  image,
  alt,
  eyebrow,
  title,
  id,
  children,
  reverse = false,
  ratio = "aspect-[4/3]",
  position = "center",
  className,
}: Readonly<{
  image: StaticImageData;
  alt: string;
  eyebrow?: string;
  title: ReactNode;
  id: string;
  children: ReactNode;
  reverse?: boolean;
  ratio?: string;
  position?: string;
  className?: string;
}>) {
  return (
    <div
      className={cn(
        "grid items-center gap-x-16 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]",
        className,
      )}
    >
      <div className={cn("relative min-w-0 overflow-hidden", ratio, reverse && "lg:order-2")}>
        <Image
          src={image}
          alt={alt}
          fill
          placeholder="blur"
          sizes="(min-width: 84rem) 40rem, (min-width: 64rem) 46vw, 100vw"
          className="object-cover"
          style={{ objectPosition: position }}
        />
      </div>
      <div className="min-w-0">
        {eyebrow ? <p className="t-eyebrow text-primary">{eyebrow}</p> : null}
        <h2 id={id} className={cn("t-h1", !!eyebrow && "mt-3")}>
          {title}
        </h2>
        <div className="mt-5 space-y-4 text-[1.0625rem] leading-relaxed">{children}</div>
      </div>
    </div>
  );
}

/** A short rule under a heading, as printed section openings use. */
export function HeadingRule({ className }: Readonly<{ className?: string }>) {
  return <span aria-hidden className={cn("bg-fg mt-6 block h-[3px] w-12", className)} />;
}
