import Image from "next/image";
import type { IconName } from "@/lib/portal";

type IconProps = {
  name: IconName;
  width: number;
  height: number;
  alt?: string;
};

export function Icon({ name, width, height, alt = "" }: IconProps) {
  return (
    <Image
      src={`/icons/${name}.svg`}
      width={width}
      height={height}
      alt={alt}
    />
  );
}
