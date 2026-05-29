import * as React from "react";

type IconProps = React.SVGProps<SVGSVGElement> & { size?: number };

const baseProps = (size: number, strokeWidth: number) => ({
  width: size,
  height: size,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
});

/** Cabeça de bovino — outline industrial. Usado para "Cabeças". */
export const CattleHeadIcon = React.forwardRef<SVGSVGElement, IconProps>(
  ({ size = 24, strokeWidth = 1.5, ...rest }, ref) => (
    <svg ref={ref} {...baseProps(size, strokeWidth as number)} {...rest}>
      {/* Chifres */}
      <path d="M5.2 7.4C4.1 6 2.8 5.6 1.8 5.8c.3 1.5 1.4 2.7 2.9 3.1" />
      <path d="M18.8 7.4C19.9 6 21.2 5.6 22.2 5.8c-.3 1.5-1.4 2.7-2.9 3.1" />
      {/* Crânio */}
      <path d="M5 10c0-2.5 3.1-4.5 7-4.5s7 2 7 4.5v2.2c0 3.6-3.1 6.3-7 6.3s-7-2.7-7-6.3z" />
      {/* Focinho */}
      <path d="M9 14.5c0-1.1 1.3-2 3-2s3 .9 3 2v.5c0 1.1-1.3 2-3 2s-3-.9-3-2z" />
      {/* Narinas e olhos */}
      <path d="M10.6 14.6h.01" />
      <path d="M13.4 14.6h.01" />
      <path d="M9 10.4h.01" />
      <path d="M15 10.4h.01" />
    </svg>
  ),
);
CattleHeadIcon.displayName = "CattleHeadIcon";

/** Boi de corpo inteiro — vista lateral, contornos limpos. Inspirado em ícone premium. */
export const BullIcon = React.forwardRef<SVGSVGElement, IconProps>(
  ({ size = 24, strokeWidth = 1.6, ...rest }, ref) => (
    <svg ref={ref} {...baseProps(size, strokeWidth as number)} {...rest}>
      {/* Chifres em V */}
      <path d="M7.2 6.2c-.6-.9-1.5-1.5-2.4-1.6.1.9.6 1.8 1.4 2.3" />
      <path d="M10.5 6c.4-.9 1.1-1.6 2-1.8-.1.9-.5 1.7-1.2 2.3" />
      {/* Orelha */}
      <path d="M10.8 7.4c.7-.2 1.4-.1 1.9.3" />
      {/* Cabeça */}
      <path d="M6.4 7.5c-.5.6-.8 1.4-.8 2.2 0 1.5 1.2 2.7 2.7 2.7h1.5c.9 0 1.7-.4 2.2-1.1l.6-.8" />
      {/* Olho */}
      <circle cx="8.2" cy="9.6" r="0.35" fill="currentColor" stroke="none" />
      {/* Focinho */}
      <path d="M5.6 10.6c-.4.2-.7.5-.8.9" />
      {/* Pescoço + linha de dorso até garupa */}
      <path d="M11.8 10.5c.8.2 1.6.6 2.3 1.1 1.6 1.1 3 1.6 5 1.6.5 0 .9.4.9.9v.6" />
      {/* Barriga */}
      <path d="M9.8 12.4c-.4 1.1-.4 2.4 0 3.5h9.4c.4-1 .5-2 .3-3" />
      {/* Cauda */}
      <path d="M19.8 13.4c.6.3 1 .9 1.1 1.6.1.7-.2 1.4-.7 1.8" />
      <path d="M20.2 16.8c-.1.4-.4.7-.8.8" />
      {/* Patas */}
      <path d="M10.6 15.9V20" />
      <path d="M12.8 15.9V20" />
      <path d="M16.6 15.9V20" />
      <path d="M18.8 15.9V20" />
      {/* Cascos */}
      <path d="M9.9 20h1.4M12.1 20h1.4M15.9 20h1.4M18.1 20h1.4" />
    </svg>
  ),
);
BullIcon.displayName = "BullIcon";


/** Grade de cabeças (controle de lote) — Rebanho/menu. */
export const HerdGridIcon = React.forwardRef<SVGSVGElement, IconProps>(
  ({ size = 24, strokeWidth = 1.5, ...rest }, ref) => (
    <svg ref={ref} {...baseProps(size, strokeWidth as number)} {...rest}>
      <rect x="3" y="3" width="7.5" height="7.5" rx="1.5" />
      <rect x="13.5" y="3" width="7.5" height="7.5" rx="1.5" />
      <rect x="3" y="13.5" width="7.5" height="7.5" rx="1.5" />
      <rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.5" />
      {/* mini chifres em cada célula */}
      <path d="M5.5 6.5c-.4-.4-.9-.6-1.3-.5M8 6.5c.4-.4.9-.6 1.3-.5" />
      <path d="M16 6.5c-.4-.4-.9-.6-1.3-.5M18.5 6.5c.4-.4.9-.6 1.3-.5" />
      <path d="M5.5 17c-.4-.4-.9-.6-1.3-.5M8 17c.4-.4.9-.6 1.3-.5" />
      <path d="M16 17c-.4-.4-.9-.6-1.3-.5M18.5 17c.4-.4.9-.6 1.3-.5" />
    </svg>
  ),
);
HerdGridIcon.displayName = "HerdGridIcon";

/** Brinco de identificação RFID — moderno, industrial. */
export const CattleTagIcon = React.forwardRef<SVGSVGElement, IconProps>(
  ({ size = 24, strokeWidth = 1.5, ...rest }, ref) => (
    <svg ref={ref} {...baseProps(size, strokeWidth as number)} {...rest}>
      <path d="M7 4.5h9.5a2 2 0 0 1 2 2V16a3.5 3.5 0 0 1-3.5 3.5H9A3.5 3.5 0 0 1 5.5 16V6a1.5 1.5 0 0 1 1.5-1.5z" />
      <circle cx="8.5" cy="8" r="1.2" />
      <path d="M11 9h5" />
      <path d="M8 13h8" />
      <path d="M8 16h5" />
    </svg>
  ),
);
CattleTagIcon.displayName = "CattleTagIcon";

/** Cabeça de touro frontal — chifres imponentes, focinho marcado. Premium. */
export const BullHeadIcon = React.forwardRef<SVGSVGElement, IconProps>(
  ({ size = 24, strokeWidth = 1.8, ...rest }, ref) => (
    <svg ref={ref} {...baseProps(size, strokeWidth as number)} {...rest}>
      {/* Chifre esquerdo — curva imponente */}
      <path d="M6.5 8.2C5 6.8 3.2 6 1.5 6.2c-.2 0 .3 1.8 1.5 2.9 1 .9 2.2 1.4 3.5 1.4" />
      {/* Chifre direito */}
      <path d="M17.5 8.2c1.5-1.4 3.3-2.2 5-2c.2 0-.3 1.8-1.5 2.9-1 .9-2.2 1.4-3.5 1.4" />
      {/* Crânio — formato touro */}
      <path d="M6 11c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5v1.5c0 1.6-.5 3.1-1.4 4.3" />
      {/* Maxilar inferior + focinho */}
      <path d="M16.6 16.8c-1 1.4-2.7 2.2-4.6 2.2s-3.6-.8-4.6-2.2" />
      <path d="M9 14.5c0-1.4 1.3-2.5 3-2.5s3 1.1 3 2.5c0 1.7-1.3 3-3 3s-3-1.3-3-3z" />
      {/* Narinas */}
      <path d="M10.6 14.2v.5" />
      <path d="M13.4 14.2v.5" />
      {/* Olhos intensos */}
      <path d="M9 10.5c.3-.3.7-.5 1.2-.5" />
      <path d="M15 10.5c-.3-.3-.7-.5-1.2-.5" />
      {/* Argola/piercing no focinho */}
      <circle cx="12" cy="16" r="0.6" />
    </svg>
  ),
);
BullHeadIcon.displayName = "BullHeadIcon";

/** Símbolo @ premium dentro de moldura hexagonal — para Arrobas. */
export const ArrobaIcon = React.forwardRef<SVGSVGElement, IconProps>(
  ({ size = 24, strokeWidth = 1.8, ...rest }, ref) => (
    <svg ref={ref} {...baseProps(size, strokeWidth as number)} {...rest}>
      {/* Hexágono externo — peso/medalha */}
      <path d="M12 2.5l8.2 4.7v9.6L12 21.5 3.8 16.8V7.2z" />
      {/* @ central — círculo + cauda */}
      <circle cx="12" cy="12" r="2.4" />
      <path d="M14.4 12v1.2c0 .9.7 1.6 1.6 1.6s1.6-.7 1.6-1.6v-1.2a5.6 5.6 0 1 0-2.2 4.5" />
    </svg>
  ),
);
ArrobaIcon.displayName = "ArrobaIcon";
