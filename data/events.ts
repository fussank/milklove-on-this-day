export interface EventItem {
  id: number;
  date: string;
  artist: string;
  type: string;
  title: {
    zh: string;
    en: string;
  };
  description: {
    zh: string;
    en: string;
  };
  image?: string;
  location?: string;
  source?: string;
}

export const events: EventItem[] = [
  {
    id: 1,
    date: "2025-12-03",
    artist: "MilkLove",
    type: "Official Event",
    title: {
      zh: "MilkLove 官方活动示例",
      en: "MilkLove Official Event Example",
    },
    description: {
      zh: "这是一条用于测试网站显示效果的示例记录，之后可以替换成真实历史资料。",
      en: "This is a sample entry for testing the archive layout.",
    },
    location: "",
    source: "",
  },
  {
    id: 2,
    date: "2023-12-03",
    artist: "Milk",
    type: "Public Appearance",
    title: {
      zh: "Milk 个人活动示例",
      en: "Milk Solo Appearance Example",
    },
    description: {
      zh: "这是一条个人活动示例记录。",
      en: "This is a sample entry for a solo appearance.",
    },
  },
  {
    id: 3,
    date: "2020-12-03",
    artist: "Love",
    type: "Early Memory",
    title: {
      zh: "Love 早期记录示例",
      en: "Love Early Memory Example",
    },
    description: {
      zh: "这是一条早期记录示例。",
      en: "This is a sample entry for an early memory.",
    },
  },
];