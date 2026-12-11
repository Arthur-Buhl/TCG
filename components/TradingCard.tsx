import { cardNo } from "@/lib/types";

type Props = {
  name: string;
  cardNumber: number;
  flavorText: string;
  imageUrl?: string | null;
  /** Habillage du cadre : applique la classe `frame-<frameStyle>` (voir globals.css). La zone photo n'est jamais touchée. */
  frameStyle?: string;
  quantity?: number;
  firstDropBy?: string | null;
  className?: string;
};

export default function TradingCard({
  name, cardNumber, flavorText, imageUrl, frameStyle = "default", quantity, firstDropBy, className = "",
}: Props) {
  return (
    <div className={`tc-card frame-${frameStyle} relative flex aspect-[2.5/3.5] w-full flex-col overflow-hidden ${className}`}>
      {/* 1. En-tête ~10 % */}
      <div className="tc-header flex h-[10%] shrink-0 items-center justify-between gap-2 px-[5%]">
        <span className="truncate text-[clamp(0.6rem,3.2cqw,0.95rem)] font-semibold">{name}</span>
        <span className="shrink-0 font-mono text-[clamp(0.55rem,2.8cqw,0.85rem)] opacity-70">{cardNo(cardNumber)}</span>
      </div>

      {/* 2. Photo 2/3 — zone fixe, hors habillage */}
      <div className="tc-photo relative flex-[2] overflow-hidden bg-zinc-900">
        {imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- images déjà compressées en WebP côté admin
          <img src={imageUrl} alt={name} className="absolute inset-0 h-full w-full object-cover" />
        ) : (
          <div className="absolute inset-0 grid place-items-center font-mono text-xs text-zinc-600">[ PHOTO 2/3 ]</div>
        )}
      </div>

      {/* 3. Pied ~24 % */}
      <div className="tc-footer flex h-[24%] shrink-0 flex-col justify-between px-[5%] py-[3%]">
        <p className="line-clamp-3 text-[clamp(0.55rem,2.8cqw,0.8rem)] leading-snug opacity-90">{flavorText}</p>
        <div className="flex items-center justify-between gap-2 text-[clamp(0.5rem,2.4cqw,0.7rem)] tracking-wide opacity-60">
          <span>LÉGENDAIRE • 0.1%</span>
          {firstDropBy && <span className="truncate">First Drop : {firstDropBy}</span>}
        </div>
      </div>

      {quantity && quantity > 1 && (
        <span className="absolute right-2 top-[12%] rounded-full bg-amber-400 px-2 py-0.5 text-xs font-bold text-zinc-950">
          x{quantity}
        </span>
      )}
    </div>
  );
}
