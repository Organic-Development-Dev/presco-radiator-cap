import { PortableText, type PortableTextBlock, type PortableTextComponents } from "next-sanity";
import Link from "next/link";
import { SanityImage } from "./SanityImage";
import type { SanityImage as SanityImageType } from "@/lib/types";
import type { BlockContent } from "@/sanity.types";
import { croppedSize, withDimensions } from "@/lib/image";
import { dataset, projectId } from "@/sanity/env";

type VideoBlock = { url?: string; caption?: string; file?: { asset?: { _ref: string } } };
type TableBlock = { imageColumn?: number; rows?: { _key: string; cells?: string[]; image?: SanityImageType }[] };

/** "file-<id>-<ext>" -> CDN URL */
function fileUrl(ref: string) {
  const [, id, ext] = ref.split("-");
  return `https://cdn.sanity.io/files/${projectId}/${dataset}/${id}.${ext}`;
}

function embedUrl(url: string) {
  const yt = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([\w-]{11})/);
  if (yt) return `https://www.youtube-nocookie.com/embed/${yt[1]}`;
  const vimeo = url.match(/vimeo\.com\/(\d+)/);
  if (vimeo) return `https://player.vimeo.com/video/${vimeo[1]}`;
  return null;
}

type VideoGroup = { _type: "videoGroup"; _key: string; videos: (VideoBlock & { _key: string })[] };

/**
 * Uploaded clips are often portrait phone videos: at full width a 9:16 clip is
 * three screens tall. Cap the height and centre them; embeds stay 16:9.
 */
function VideoFigure({
  value,
  className,
  videoClassName = "mx-auto max-h-[70vh] w-auto max-w-full",
}: {
  value: VideoBlock;
  className?: string;
  /** Sizing for uploaded clips; grouped clips share a fixed height so they line up. */
  videoClassName?: string;
}) {
  const src = value.file?.asset?._ref ? fileUrl(value.file.asset._ref) : value.url;
  if (!src) return null;
  const embed = embedUrl(src);
  return (
    <figure className={className}>
      {embed ? (
        <div className="relative aspect-video overflow-hidden rounded-lg">
          <iframe
            src={embed}
            title={value.caption ?? "Video"}
            className="absolute inset-0 h-full w-full"
            allow="accelerometer; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            loading="lazy"
          />
        </div>
      ) : (
        <video
          // #t=0.1 makes mobile browsers show the first frame instead of a black box.
          src={`${src}#t=0.1`}
          controls
          playsInline
          preload="metadata"
          className={`block rounded-lg bg-black shadow-sm ${videoClassName}`}
        />
      )}
      {value.caption && <figcaption className="mt-2 text-center text-sm text-gray-500">{value.caption}</figcaption>}
    </figure>
  );
}

type TableRow = NonNullable<TableBlock["rows"]>[number];

/**
 * A table with an image column (e.g. packaging options) reads better as one card per row:
 * photo, the first column as the title, the rest as labelled lines. Cells keep their line breaks.
 */
function OptionCards({ head, rows, imageColumn }: { head: string[]; rows: TableRow[]; imageColumn: number }) {
  const imageIndex = imageColumn - 1;
  const columns = head.map((label, i) => ({ label, i })).filter(({ i }) => i !== imageIndex);
  const [titleColumn, ...detailColumns] = columns;
  return (
    <ul className="my-8 space-y-5">
      {rows.map((row) => (
        <li key={row._key} className="overflow-hidden rounded-xl border border-gray-200 sm:grid sm:grid-cols-[16rem_1fr]">
          <div className="relative aspect-[3/2] bg-surface sm:aspect-auto sm:min-h-48">
            {row.image?.asset ? (
              <SanityImage image={withDimensions(row.image)} alt={row.image.alt ?? ""} fill sizes="(min-width: 640px) 256px, 100vw" className="object-cover" />
            ) : (
              <svg aria-hidden="true" viewBox="0 0 24 24" className="absolute inset-0 m-auto size-16 fill-none stroke-gray-400 stroke-[1.25]">
                <path d="M3 7.5 12 3l9 4.5v9L12 21l-9-4.5v-9Z M3 7.5 12 12l9-4.5 M12 12v9" strokeLinejoin="round" />
              </svg>
            )}
          </div>
          <div className="p-5 sm:p-6">
            <h2 className="text-lg font-bold text-accent">{row.cells?.[titleColumn.i]}</h2>
            <dl className="mt-3 grid gap-4 sm:grid-cols-2">
              {detailColumns.map(({ label, i }) =>
                row.cells?.[i]?.trim() ? (
                  <div key={i}>
                    <dt className="text-xs font-semibold tracking-wide text-gray-500 uppercase">{label}</dt>
                    <dd className="mt-1 text-sm leading-relaxed whitespace-pre-line">{row.cells[i]}</dd>
                  </div>
                ) : null,
              )}
            </dl>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Plain table on wider screens; on phones each row becomes a small card with the column names as labels. */
function DataTable({ head, rows }: { head: string[]; rows: TableRow[] }) {
  return (
    <div className="my-8">
      <div className="hidden overflow-x-auto rounded-xl border border-gray-200 sm:block">
        <table className="min-w-full border-collapse text-sm">
          <thead className="bg-surface text-accent">
            <tr>
              {head.map((cell, i) => (
                <th key={i} scope="col" className="px-4 py-3 text-left text-xs font-semibold tracking-wide uppercase">
                  {cell}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {rows.map((row) => (
              <tr key={row._key} className="align-top">
                {row.cells?.map((cell, i) =>
                  i === 0 ? (
                    <th key={i} scope="row" className="px-4 py-3 text-left font-semibold whitespace-pre-line text-ink">
                      {cell}
                    </th>
                  ) : (
                    <td key={i} className="px-4 py-3 whitespace-pre-line">
                      {cell}
                    </td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="space-y-3 sm:hidden">
        {rows.map((row) => (
          <li key={row._key} className="rounded-xl border border-gray-200 p-4">
            <p className="font-semibold whitespace-pre-line text-accent">{row.cells?.[0]}</p>
            <dl className="mt-2 space-y-1.5 text-sm">
              {head.slice(1).map((label, i) =>
                row.cells?.[i + 1]?.trim() ? (
                  <div key={i} className="grid grid-cols-[minmax(6rem,40%)_1fr] gap-3">
                    <dt className="text-gray-500">{label}</dt>
                    <dd className="whitespace-pre-line">{row.cells[i + 1]}</dd>
                  </div>
                ) : null,
              )}
            </dl>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Merge runs of 2+ consecutive video blocks into one videoGroup block. */
function groupVideos(blocks: PortableTextBlock[]): PortableTextBlock[] {
  const out: PortableTextBlock[] = [];
  for (let i = 0; i < blocks.length; ) {
    let j = i;
    while (j < blocks.length && blocks[j]._type === "video") j++;
    if (j - i >= 2) {
      const videos = blocks.slice(i, j) as unknown as VideoGroup["videos"];
      out.push({ _type: "videoGroup", _key: `${videos[0]._key}-group`, videos } as unknown as PortableTextBlock);
      i = j;
    } else {
      out.push(blocks[i]);
      i++;
    }
  }
  return out;
}

const components: PortableTextComponents = {
  block: {
    h2: ({ children }) => <h2 className="mt-10 mb-4 text-2xl font-semibold text-accent">{children}</h2>,
    h3: ({ children }) => <h3 className="mt-8 mb-3 text-xl font-semibold text-accent">{children}</h3>,
    h4: ({ children }) => <h4 className="mt-6 mb-2 text-lg font-semibold">{children}</h4>,
    blockquote: ({ children }) => (
      <blockquote className="my-6 border-l-4 border-accent pl-4 italic">{children}</blockquote>
    ),
    normal: ({ children }) => <p className="my-4 leading-relaxed whitespace-pre-line">{children}</p>,
  },
  list: {
    bullet: ({ children }) => <ul className="my-4 list-disc space-y-2 pl-6">{children}</ul>,
    number: ({ children }) => <ol className="my-4 list-decimal space-y-2 pl-6">{children}</ol>,
    indent: ({ children }) => <ul className="my-3 list-none space-y-2 pl-6 sm:pl-10 [&_ul]:my-2">{children}</ul>,
  },
  marks: {
    link: ({ value, children }) => {
      // An uploaded file wins over the URL; files open in a new tab.
      const fileRef: string | undefined = value?.file?.asset?._ref;
      if (fileRef) {
        return (
          <a href={fileUrl(fileRef)} target="_blank" rel="noopener" className="text-accent underline underline-offset-2 hover:no-underline">
            {children}
          </a>
        );
      }
      const href: string = value?.href ?? "#";
      const external = /^https?:\/\//.test(href) || value?.blank;
      // Filtered catalogue URLs are served through a rewrite: next/link would keep showing the
      // static listing (see CLAUDE.md), so those get a plain link and a full page load.
      if (href.startsWith("/") && !/^\/products\/[^?#]*\?/.test(href)) {
        return (
          <Link href={href} className="text-accent underline underline-offset-2 hover:no-underline">
            {children}
          </Link>
        );
      }
      return (
        <a
          href={href}
          className="text-accent underline underline-offset-2 hover:no-underline"
          {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
        >
          {children}
        </a>
      );
    },
  },
  types: {
    image: ({ value }: { value: SanityImageType & { caption?: string } }) => {
      // Never stretch an image beyond its real size (small photos looked blown up at full width).
      const size = croppedSize(value);
      const width = Math.min(size?.width ?? 960, 960);
      const image = withDimensions(value);
      return (
        <figure className="my-8" style={{ maxWidth: width }}>
          <SanityImage image={image} width={width} className="h-auto w-full rounded-lg" sizes={`(min-width: ${width}px) ${width}px, 100vw`} />
          {value.caption && <figcaption className="mt-2 text-center text-sm text-gray-500">{value.caption}</figcaption>}
        </figure>
      );
    },
    video: ({ value }: { value: VideoBlock }) => <VideoFigure value={value} className="my-8" />,
    // Consecutive videos, grouped by groupVideos() so they sit side by side.
    // Equal portrait tiles, two across even on phones (tap for full screen).
    videoGroup: ({ value }: { value: VideoGroup }) => (
      <div className="my-8 grid max-w-3xl grid-cols-2 gap-3 sm:gap-6">
        {value.videos.map((video) => (
          <VideoFigure key={video._key} value={video} videoClassName="aspect-[3/4] w-full object-contain" />
        ))}
      </div>
    ),
    table: ({ value }: { value: TableBlock }) => {
      const [head, ...rows] = value.rows ?? [];
      if (!head?.cells?.length) return null;
      return value.imageColumn ? <OptionCards head={head.cells} rows={rows} imageColumn={value.imageColumn} /> : <DataTable head={head.cells} rows={rows} />;
    },
  },
};

/** Rich text from any `blockContent` field (typed by typegen); plain strings render as one paragraph. */
export function RichText({ value, className }: { value: BlockContent | string | null | undefined; className?: string }) {
  if (!value?.length) return null;
  if (typeof value === "string") {
    return (
      <div className={className}>
        <p className="my-4 leading-relaxed whitespace-pre-line">{value}</p>
      </div>
    );
  }
  return (
    <div className={className}>
      <PortableText value={groupVideos(value as unknown as PortableTextBlock[])} components={components} />
    </div>
  );
}
