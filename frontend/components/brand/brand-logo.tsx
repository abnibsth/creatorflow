interface BrandIconProps {
  /**
   * "app" renders the rounded squircle gradient app icon.
   * "emblem" renders the standalone flowing CF mark on light surfaces.
   * "hero" renders the standalone flowing CF mark in white + lime for blue hero backgrounds.
   */
  variant?: "app" | "emblem" | "hero";
  className?: string;
  idPrefix?: string;
}

export function BrandIcon({
  variant = "app",
  className = "h-8 w-8",
  idPrefix,
}: BrandIconProps) {
  const prefix = idPrefix ?? variant;
  const bgId = `cf-bg-${prefix}`;
  const blueId = `cf-blue-${prefix}`;
  const limeId = `cf-lime-${prefix}`;

  if (variant === "app") {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 512 512"
        fill="none"
        className={`shrink-0 ${className}`}
      >
        <defs>
          <linearGradient
            id={bgId}
            x1="36"
            y1="28"
            x2="468"
            y2="488"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#22E4FF" />
            <stop offset="48%" stopColor="#0996FF" />
            <stop offset="100%" stopColor="#004CFF" />
          </linearGradient>
          <linearGradient
            id={limeId}
            x1="256"
            y1="202"
            x2="416"
            y2="254"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#C4FF38" />
            <stop offset="100%" stopColor="#9BE815" />
          </linearGradient>
        </defs>
        <rect x="16" y="16" width="480" height="480" rx="118" fill={`url(#${bgId})`} />
        <path
          d="M314 136H264C166 136 108 198 108 278C108 338 148 376 204 376C242 376 266 360 286 340C296 330 308 326 324 326H336C350 326 360 319 368 306L384 280C387 274 383 268 376 268H298C272 268 254 280 242 302C232 318 222 324 206 324C180 324 164 304 164 274C164 224 198 190 254 190H284C294 190 302 185 308 176L322 150C326 143 321 136 314 136Z"
          fill="#FFFFFF"
        />
        <path
          d="M294 202H408C415 202 419 208 415 214L392 242C384 250 374 254 362 254H260C254 254 251 248 255 242L274 216C280 207 286 202 294 202Z"
          fill={`url(#${limeId})`}
        />
      </svg>
    );
  }

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 360 280"
      fill="none"
      className={`shrink-0 ${className}`}
    >
      <defs>
        <linearGradient
          id={blueId}
          x1="26"
          y1="220"
          x2="292"
          y2="30"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#22E4FF" />
          <stop offset="50%" stopColor="#0996FF" />
          <stop offset="100%" stopColor="#004CFF" />
        </linearGradient>
        <linearGradient
          id={limeId}
          x1="176"
          y1="86"
          x2="338"
          y2="140"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#C4FF38" />
          <stop offset="100%" stopColor="#9BE815" />
        </linearGradient>
      </defs>
      <path
        d="M234 20H184C86 20 28 82 28 162C28 222 68 260 124 260C162 260 186 244 206 224C216 214 228 210 244 210H256C270 210 280 203 288 190L304 164C307 158 303 152 296 152H218C192 152 174 164 162 186C152 202 142 208 126 208C100 208 84 188 84 158C84 108 118 74 174 74H204C214 74 222 69 228 60L242 34C246 27 241 20 234 20Z"
        fill={variant === "hero" ? "#FFFFFF" : `url(#${blueId})`}
      />
      <path
        d="M214 86H328C335 86 339 92 335 98L312 126C304 134 294 138 282 138H180C174 138 171 132 175 126L194 100C200 91 206 86 214 86Z"
        fill={`url(#${limeId})`}
      />
    </svg>
  );
}

interface BrandLogoProps {
  /**
   * "light": standalone blue+lime emblem + navy "Creator" + azure italic "Flow" (marketing light surface, footer, mobile auth).
   * "hero": white+lime emblem + white "Creator" + lime italic "Flow" (sky-blue hero & auth aside).
   * "app": rounded squircle app icon + navy "Creator" + azure italic "Flow" (workspace sidebar, status, error pages).
   */
  variant?: "light" | "hero" | "app";
  size?: "sm" | "md";
  idPrefix?: string;
}

export function BrandLogo({
  variant = "light",
  size = "md",
  idPrefix,
}: BrandLogoProps) {
  const isSm = size === "sm";
  const iconClass =
    variant === "app"
      ? isSm
        ? "h-7 w-7"
        : "h-8 w-8"
      : isSm
        ? "h-6 w-8"
        : "h-7 w-9";
  const textClass = isSm
    ? "text-[15px] font-bold tracking-tight"
    : "text-[17px] font-bold tracking-tight";

  return (
    <span className="inline-flex items-center gap-2 select-none">
      <BrandIcon
        variant={variant === "app" ? "app" : variant === "hero" ? "hero" : "emblem"}
        className={iconClass}
        idPrefix={idPrefix}
      />
      <span className={textClass}>
        <span className={variant === "hero" ? "text-white" : "text-[#0B1B3B]"}>
          Creator
        </span>
        <span
          className={`italic ${
            variant === "hero" ? "text-lime" : "text-[#0084FF]"
          }`}
        >
          Flow
        </span>
      </span>
    </span>
  );
}
