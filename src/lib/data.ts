export const navGroups = [
  { label: "Workspace", items: [
    { label: "Dashboard", href: "/dashboard", icon: "layout" },
    { label: "Tender Analyzer", href: "/analyzer", icon: "scan" },
    { label: "Eligibility Checker", href: "/eligibility", icon: "check" },
    { label: "Risk Analysis", href: "/risk", icon: "shield" },
  ] },
  { label: "Bid management", items: [
    { label: "Bid Proposals", href: "/proposals", icon: "file" },
    { label: "PDF Reports", href: "/reports", icon: "report" },
  ] },
  { label: "Workspace settings", items: [
    { label: "Company Profile", href: "/company", icon: "building" },
    { label: "Settings", href: "/settings", icon: "settings" },
  ] },
] as const;
