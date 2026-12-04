import Image from "next/image";

type IconProps = {
  name: string;
  size: number;
};

export function Icon({ name, size }: IconProps) {
  return (
    <Image
      src={`/icons/${name}.svg`}
      alt=""
      width={size}
      height={size}
      className="shrink-0"
    />
  );
}
