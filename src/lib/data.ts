export const activities = [
  { title: "Smart City Command Centre", authority: "Pune Municipal Corporation", date: "Today, 10:42 AM", score: 92, status: "Eligible" },
  { title: "Solar Rooftop Installation — Phase II", authority: "Maharashtra State Electricity Board", date: "Today, 9:18 AM", score: 76, status: "Review needed" },
  { title: "District Hospital Equipment Supply", authority: "Directorate of Health Services", date: "Yesterday, 4:36 PM", score: 88, status: "Eligible" },
  { title: "Road Resurfacing Package C-14", authority: "National Highways Authority of India", date: "Yesterday, 2:05 PM", score: 41, status: "Not eligible" },
];

export const deadlines = [
  { title: "Smart City Command Centre", org: "Pune Municipal Corporation", date: "28 Nov", days: 3, color: "text-rose-300" },
  { title: "Solar Rooftop Installation", org: "Maharashtra State Electricity Board", date: "02 Dec", days: 7, color: "text-amber-300" },
  { title: "Hospital Equipment Supply", org: "Directorate of Health Services", date: "08 Dec", days: 13, color: "text-emerald-300" },
];

export const chartData = [
  { month: "Jun", eligible: 18, screened: 26 }, { month: "Jul", eligible: 23, screened: 34 },
  { month: "Aug", eligible: 20, screened: 31 }, { month: "Sep", eligible: 31, screened: 42 },
  { month: "Oct", eligible: 28, screened: 39 }, { month: "Nov", eligible: 37, screened: 48 },
];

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

export const iconByKey = { layout: "LayoutDashboard", scan: "ScanSearch", check: "BadgeCheck", shield: "ShieldAlert", file: "Files", report: "FileBarChart", building: "Building2", settings: "Settings2" } as const;
