// antd's theme, set from the same tokens as styles/index.css so antd
// components and Tailwind classes look like one design system.
export const BRAND = {
  teal: "#0E4D49",
  orange: "#EB5E28",
  orangeHover: "#F17A45",
  orangeActive: "#D24A14",
  surface: "#F8F9FA",
  line: "#EAECEF",
  ink: "#1D2433",
  muted: "#667085",
};

export const antdTheme = {
  token: {
    colorPrimary: BRAND.orange,
    colorLink: BRAND.teal,
    colorLinkHover: "#135A54",
    colorText: BRAND.ink,
    colorTextSecondary: BRAND.muted,
    colorBgLayout: BRAND.surface,
    colorBorder: "#DDE1E6",
    colorBorderSecondary: BRAND.line,
    colorSuccess: "#1F9254",
    colorWarning: "#D98A00",
    colorError: "#D92D20",
    colorInfo: "#2456B8",
    fontFamily:
      '"Plus Jakarta Sans Variable", "Plus Jakarta Sans", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif',
    fontSize: 14,
    borderRadius: 8,
    borderRadiusLG: 14,
    borderRadiusSM: 6,
    controlHeight: 36,
    wireframe: false,
  },
  components: {
    Button: {
      fontWeight: 600,
      primaryShadow: "none",
      defaultShadow: "none",
      dangerShadow: "none",
    },
    Table: {
      headerBg: BRAND.surface,
      headerColor: BRAND.muted,
      headerSplitColor: "transparent",
      rowHoverBg: "#FBFCFC",
      borderColor: BRAND.line,
    },
    Modal: { titleFontSize: 17 },
    Drawer: { paddingLG: 24 },
    Tabs: { itemSelectedColor: BRAND.orange, inkBarColor: BRAND.orange },
    Segmented: {
      itemSelectedBg: BRAND.orange,
      itemSelectedColor: "#fff",
      trackBg: "#EEF0F3",
    },
    Card: { headerFontSize: 15 },
  },
};
