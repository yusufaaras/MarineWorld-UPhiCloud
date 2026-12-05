import React from "react";
import type { BrandNameTypographyStyle } from "@/lib/types";

interface StyledBrandNameProps {
  name: string;
  style?: BrandNameTypographyStyle | string | null;
}

/**
 * Splits a brand name into a leading primary part and a secondary part
 * (preferring explicit separators like "|", "·", "–", otherwise the first word).
 */
function splitBrandName(raw: string): { primary: string; rest: string } {
  const text = String(raw || "").trim();
  if (!text) return { primary: "", rest: "" };

  const sepMatch = text.match(/^(.+?)(\s*[|·•–—]\s*.*)$/);
  if (sepMatch) {
    return { primary: sepMatch[1], rest: sepMatch[2] };
  }

  const spaceIdx = text.indexOf(" ");
  if (spaceIdx > 0) {
    return { primary: text.slice(0, spaceIdx), rest: text.slice(spaceIdx) };
  }

  return { primary: text, rest: "" };
}

/**
 * Renders a company Trading / Brand Name using MarineWorld's unified Inter font
 * and fixed heading scale, varying ONLY weight & italic per company preference:
 * - BOLD:        Inter Bold
 * - NORMAL:      Inter Regular
 * - BOLD_NORMAL: Primary part Bold, secondary part Regular (e.g. RIVA | Pre Owned)
 * - ITALIC:      Primary part Bold Italic, secondary part Italic (e.g. RIVA | Pre Owned)
 */
export const StyledBrandName: React.FC<StyledBrandNameProps> = ({ name, style }) => {
  const mode = String(style || "BOLD").toUpperCase();

  if (mode === "NORMAL") {
    return <span className="font-normal not-italic">{name}</span>;
  }

  if (mode === "BOLD_NORMAL") {
    const { primary, rest } = splitBrandName(name);
    return (
      <>
        <span className="font-bold not-italic">{primary}</span>
        {rest && <span className="font-normal not-italic">{rest}</span>}
      </>
    );
  }

  if (mode === "ITALIC") {
    const { primary, rest } = splitBrandName(name);
    return (
      <>
        <span className="font-bold italic">{primary}</span>
        {rest && <span className="font-normal italic">{rest}</span>}
      </>
    );
  }

  // Default: BOLD
  return <span className="font-bold not-italic">{name}</span>;
};
