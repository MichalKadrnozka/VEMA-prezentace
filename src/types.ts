export type Category = { id: string; name: string; color: string };

export type Bullet = string | { text: string; level: number };
export type TopicPart = {
  id: string;
  partLabel?: string;
  sourceSlide?: number;
  subtitle?: string;
  description?: string;
  bullets: Bullet[];
  narration?: string;
  images?: number[];
};

export type Topic = TopicPart & {
  categoryId: string;
  title: string;
  code?: string;
  enabled?: boolean;
  parts?: TopicPart[];
};

export type Reference = {
  id: string;
  sector: string;
  customer: string;
  summary: string;
  metric?: string;
  tags?: string[];
};

export type Salesperson = {
  id: string;
  name: string;
  role: string;
  phone: string;
  email: string;
  note?: string;
};

export type Sector = { id: string; name: string; short: string; description?: string; proTitle?: string };

export type Content = {
  meta: { version: number; updatedAt: string; note: string };
  brand: {
    name: string;
    tagline: string;
    footer: string;
    logo: string;
    logoWhite: string;
  };
  company: {
    divisions?: string[];
    industries?: string[];
    title: string;
    paragraphs: string[];
    stats: { value: string; label: string }[];
    timeline: { year: string; text: string }[];
    bullets: string[];
  };
  categories: Category[];
  topics: Topic[];
  sectors: Sector[];
  references: Reference[];
  referenceImages: Record<string, string>;
  salespeople: Salesperson[];
  narrations: Record<string, string>;
  settings: {
    nextSteps: string[];
  };
};

export type Role = "user" | "admin";

export type BuilderCfg = {
  customer: string;
  referenceIds: string[];
  partIds: Record<string, string[]>;
  validUntil: string;
  voice: string;
  salespersonId: string;
  presentationTitle: string;
  topicIds: string[];
  includeCompany: boolean;
  includeOverview: boolean;
  includeSummary: boolean;
  includeContact: boolean;
  excelUrl: string;
  note: string;
  date: string;
};

export type VideoJob = {
  id: string;
  status: "queued" | "running" | "done" | "error";
  phase?: "prepare" | "convert" | "render" | "merge" | "done";
  count?: number;
  current?: number;
  completed?: number;
  title?: string;
  size?: number;
  progress: number;
  step: string;
  log: string[];
  error?: string;
  url?: string;
  duration?: number;
};
