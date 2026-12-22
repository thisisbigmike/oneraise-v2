import Image from "next/image";

export function BackerStack({
  backers,
  totalCount,
  max = 5,
  size = "md",
}: {
  backers: { id: number; initials: string; photoUrl: string | null }[];
  totalCount: number;
  max?: number;
  size?: "sm" | "md";
}) {
  const shown = backers.slice(0, max);
  const extra = totalCount - shown.length;
  return (
    <div className={`ms-backers ms-backers--${size}`}>
      <div className="ms-backers__list">
        {shown.map((b) => (
          <span key={b.id} className="ms-backers__face">
            {b.photoUrl ? <Image src={b.photoUrl} alt="" width={32} height={32} unoptimized /> : b.initials}
          </span>
        ))}
        {extra > 0 && <span className="ms-backers__more">+{extra}</span>}
      </div>
    </div>
  );
}
