/* FindIt AI — shared Tailwind CDN config. Tokens come from DESIGN.md (Campus Compass).
   Load right after https://cdn.tailwindcss.com in every screen. */
/* Guard: keeps the page from throwing if the CDN script failed to load. */
window.tailwind = window.tailwind || {};
tailwind.config = {
  theme: {
    extend: {
      colors: {
        "surface": "#f7f9fb", "surface-dim": "#d8dadc", "surface-bright": "#f7f9fb",
        "surface-container-lowest": "#ffffff", "surface-container-low": "#f2f4f6",
        "surface-container": "#eceef0", "surface-container-high": "#e6e8ea",
        "surface-container-highest": "#e0e3e5", "surface-variant": "#e0e3e5",
        "on-surface": "#191c1e", "on-surface-variant": "#444653",
        "inverse-surface": "#2d3133", "inverse-on-surface": "#eff1f3",
        "outline": "#757684", "outline-variant": "#c4c5d5", "surface-tint": "#3755c3",
        "background": "#f7f9fb", "on-background": "#191c1e",
        "hairline": "#e2e8f0", "input-border": "#cbd5e1",
        "primary": "#00288e", "on-primary": "#ffffff",
        "primary-container": "#1e40af", "on-primary-container": "#a8b8ff",
        "inverse-primary": "#b8c4ff",
        "primary-fixed": "#dde1ff", "primary-fixed-dim": "#b8c4ff",
        "on-primary-fixed": "#001453", "on-primary-fixed-variant": "#173bab",
        "secondary": "#006a61", "on-secondary": "#ffffff",
        "secondary-container": "#86f2e4", "on-secondary-container": "#006f66",
        "secondary-fixed": "#89f5e7", "secondary-fixed-dim": "#6bd8cb",
        "on-secondary-fixed": "#00201d", "on-secondary-fixed-variant": "#005049",
        "tertiary": "#532a00", "on-tertiary": "#ffffff",
        "tertiary-container": "#743d00", "on-tertiary-container": "#ffa85d",
        "tertiary-fixed": "#ffdcc3", "tertiary-fixed-dim": "#ffb77d",
        "on-tertiary-fixed": "#2f1500", "on-tertiary-fixed-variant": "#6e3900",
        "error": "#ba1a1a", "on-error": "#ffffff",
        "error-container": "#ffdad6", "on-error-container": "#93000a"
      },
      /* DESIGN.md `rounded`: inputs/buttons = DEFAULT, cards = md/lg, chips = full */
      borderRadius: {
        "sm": "0.25rem", "DEFAULT": "0.5rem", "md": "0.75rem",
        "lg": "1rem", "xl": "1.5rem", "full": "9999px"
      },
      /* DESIGN.md Elevation & Depth */
      boxShadow: {
        "xs": "0 1px 2px rgba(15, 23, 42, 0.04)",
        "hover": "0 8px 24px -4px rgba(30, 64, 175, 0.08)",
        "overlay": "0 20px 32px -8px rgba(15, 23, 42, 0.12)"
      },
      spacing: {
        "gutter": "1.25rem", "gutter-mobile": "0.75rem",
        "margin": "2rem", "margin-mobile": "1rem",
        "space-xs": "0.25rem", "space-sm": "0.5rem", "space-md": "1rem",
        "space-lg": "1.5rem", "space-xl": "2.5rem"
      },
      fontFamily: {
        "sans": ["Rubik", "sans-serif"],
        "headline-xl": ["Rubik"], "headline-xl-mobile": ["Rubik"],
        "headline-lg": ["Rubik"], "headline-lg-mobile": ["Rubik"],
        "headline-md": ["Rubik"], "headline-sm": ["Rubik"],
        "body-lg": ["Rubik"], "body-md": ["Rubik"], "body-sm": ["Rubik"],
        "label-lg": ["Rubik"], "label-md": ["Rubik"], "label-sm": ["Rubik"]
      },
      fontSize: {
        "headline-xl": ["40px", { lineHeight: "52px", fontWeight: "700" }],
        "headline-xl-mobile": ["30px", { lineHeight: "40px", fontWeight: "700" }],
        "headline-lg": ["32px", { lineHeight: "42px", fontWeight: "600" }],
        "headline-lg-mobile": ["24px", { lineHeight: "32px", fontWeight: "600" }],
        "headline-md": ["22px", { lineHeight: "30px", fontWeight: "600" }],
        "headline-sm": ["18px", { lineHeight: "26px", fontWeight: "600" }],
        "body-lg": ["16px", { lineHeight: "26px", fontWeight: "400" }],
        "body-md": ["14px", { lineHeight: "22px", fontWeight: "400" }],
        "body-sm": ["12px", { lineHeight: "18px", fontWeight: "400" }],
        "label-lg": ["14px", { lineHeight: "20px", fontWeight: "600" }],
        "label-md": ["12px", { lineHeight: "16px", fontWeight: "500" }],
        "label-sm": ["10px", { lineHeight: "14px", fontWeight: "500" }]
      }
    }
  }
};
