"use client";

import { useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "../lib/supabase";
import styles from "./page.module.css";
interface EventItem {
  id: number;
  date: string | null;
  artist: string | null;
  type: string | null;
  title: { zh: string; en: string };
  description: { zh: string; en: string };
  image?: string | null;
  location?: string | null;
  source?: string | null;
}

const monthsEN = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const weekdaysEN = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
const weekdaysZH = ["日", "一", "二", "三", "四", "五", "六"];

export default function Home() {
  const today = new Date();

  const [events, setEvents] = useState<EventItem[]>([]);
  const [eventsLoading, setEventsLoading] = useState(true);
  const [eventsError, setEventsError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadEvents() {
      try {
        const supabase = getSupabaseBrowserClient();
        const { data, error } = await supabase
          .from("events")
          .select("id, date, artist, event_type, title, description, image, location, source")
          .eq("status", "published")
          .order("date", { ascending: false });

        if (error) throw error;

        if (active) {
          setEvents(
            (data ?? []).map((item) => ({
              id: item.id,
              date: item.date,
              artist: item.artist,
              type: item.event_type,
              title: item.title as { zh: string; en: string },
              description: item.description as { zh: string; en: string },
              image: item.image,
              location: item.location,
              source: item.source,
            }))
          );
          setEventsError("");
        }
      } catch (error) {
        if (active) {
          setEventsError(
            error instanceof Error ? error.message : "Unable to load memories."
          );
        }
      } finally {
        if (active) setEventsLoading(false);
      }
    }

    loadEvents();
    return () => {
      active = false;
    };
  }, []);

  const [date, setDate] = useState({
    month: today.getMonth() + 1,
    day: today.getDate(),
  });

  const [language, setLanguage] = useState<"EN" | "中文">("EN");
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState(
    today.getMonth() + 1
  );

  const isEnglish = language === "EN";

  const formattedDate = isEnglish
    ? `${monthsEN[date.month - 1].toUpperCase()} ${date.day}`
    : `${date.month}月${date.day}日`;

  const formattedCalendarMonth = isEnglish
    ? monthsEN[calendarMonth - 1].toUpperCase()
    : `${calendarMonth}月`;

  const daysInMonth = new Date(2024, calendarMonth, 0).getDate();

  const firstDay = new Date(
    2024,
    calendarMonth - 1,
    1
  ).getDay();

  // 切换月份
  const changeMonth = (amount: number) => {
    setCalendarMonth((current) => {
      let next = current + amount;

      if (next > 12) next = 1;
      if (next < 1) next = 12;

      return next;
    });
  };

  // 选择日期
  const selectDate = (day: number) => {
    setDate({
      month: calendarMonth,
      day,
    });

    setCalendarOpen(false);
  };

  // 前一天 / 后一天
  const changeDay = (amount: number) => {
    const currentDate = new Date(
      2024,
      date.month - 1,
      date.day
    );

    currentDate.setDate(currentDate.getDate() + amount);

    setDate({
      month: currentDate.getMonth() + 1,
      day: currentDate.getDate(),
    });

    setCalendarMonth(currentDate.getMonth() + 1);
  };

  // 筛选当天的事件
  const filteredEvents = events
    .filter((event) => {
      if (!event.date) return false;
      const eventDate = new Date(`${event.date}T00:00:00`);

      return (
        eventDate.getMonth() + 1 === date.month &&
        eventDate.getDate() === date.day
      );
    })
    .sort((a, b) => {
      return (
        new Date(b.date ?? 0).getTime() -
        new Date(a.date ?? 0).getTime()
      );
    });

  return (
    <main className={styles.page}>
      {/* Header */}

      <header className={styles.header}>
        <div className={styles.brand}>
          <span className={styles.milk}>MILK</span>
          <span className={styles.love}>LOVE</span>
          <span className={styles.archive}>ARCHIVE</span>
        </div>

        <div className={styles.languageSwitch}>
          <button
            className={`${styles.languageOption} ${
              !isEnglish ? styles.languageActive : ""
            }`}
            onClick={() => setLanguage("中文")}
          >
            中文
          </button>

          <button
            className={`${styles.languageOption} ${
              isEnglish ? styles.languageActive : ""
            }`}
            onClick={() => setLanguage("EN")}
          >
            EN
          </button>
        </div>
      </header>

      {/* Hero */}

<section className={styles.hero}>
  <div className={styles.heroDecoration} />

  <div className={styles.heroContent}>
    <p className={styles.eyebrow}>
      A COLLECTION OF MEMORIES
    </p>

    <h1>
      MILKLOVE
      <br />
      <span
        className={`${styles.floatingTitle} ${
          isEnglish ? styles.englishTitle : styles.chineseTitle
        }`}
      >
        {isEnglish ? "On This Day" : "那年今日"}
      </span>
    </h1>

    <p className={styles.subtitle}>
      {isEnglish
        ? "Every day holds a memory worth remembering."
        : "每一天，都有值得珍藏的回忆。"}
    </p>
  </div>
</section>

      {/* Date Picker */}

      <section className={styles.dateSection}>
        <p className={styles.sectionLabel}>
          {isEnglish ? "SELECT A DATE" : "选择日期"}
        </p>

        <div className={styles.datePicker}>
          <button
            className={styles.arrow}
            onClick={() => changeDay(-1)}
            aria-label="Previous day"
          >
            ‹
          </button>

          <button
            className={styles.dateButton}
            onClick={() => {
              setCalendarMonth(date.month);
              setCalendarOpen(!calendarOpen);
            }}
          >
            <span>{formattedDate}</span>
            <span className={styles.calendarIcon}>▦</span>
          </button>

          <button
            className={styles.arrow}
            onClick={() => changeDay(1)}
            aria-label="Next day"
          >
            ›
          </button>

          {/* Calendar */}

          {calendarOpen && (
            <div className={styles.calendar}>
              <div className={styles.calendarHeader}>
                <button
                  onClick={() => changeMonth(-1)}
                  aria-label="Previous month"
                >
                  ‹
                </button>

                <strong>{formattedCalendarMonth}</strong>

                <button
                  onClick={() => changeMonth(1)}
                  aria-label="Next month"
                >
                  ›
                </button>
              </div>

              <div className={styles.calendarGrid}>
                {(isEnglish ? weekdaysEN : weekdaysZH).map(
                  (weekday, index) => (
                    <div
                      className={styles.weekday}
                      key={index}
                    >
                      {weekday}
                    </div>
                  )
                )}

                {Array.from({ length: firstDay }).map(
                  (_, index) => (
                    <div key={`empty-${index}`} />
                  )
                )}

                {Array.from(
                  { length: daysInMonth },
                  (_, index) => index + 1
                ).map((day) => (
                  <button
                    key={day}
                    className={
                      date.month === calendarMonth &&
                      date.day === day
                        ? styles.activeDay
                        : ""
                    }
                    onClick={() => selectDate(day)}
                  >
                    {day}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className={styles.selectedDate}>
          {formattedDate}
        </div>
      </section>

      {/* Memories */}

      <section className={styles.memories}>
        <div className={styles.memoriesHeader}>
          <div>
            <p className={styles.sectionLabel}>
              {isEnglish ? "LOOKING BACK" : "回顾过往"}
            </p>

            <h2>
              {isEnglish
                ? "Our Little Moments"
                : "那些相爱的点滴"}
            </h2>
          </div>

          <div className={styles.colorDots}>
            <i className={styles.greenDot}></i>
            <i className={styles.pinkDot}></i>
            <i className={styles.orangeDot}></i>
          </div>
        </div>

        {eventsLoading ? (
          <div className={styles.empty}>
            <p>{isEnglish ? "Loading memories..." : "正在加载回忆..."}</p>
          </div>
        ) : eventsError ? (
          <div className={styles.empty}>
            <p>{isEnglish ? "Memories could not be loaded. Please try again later." : "暂时无法加载回忆，请稍后再试。"}</p>
          </div>
        ) : filteredEvents.length > 0 ? (
          <div className={styles.gallery}>
            {filteredEvents.map((event) => {
              const title = isEnglish
                ? event.title.en
                : event.title.zh;

              const description = isEnglish
                ? event.description.en
                : event.description.zh;

              return (
                <article
                  className={styles.card}
                  key={event.id}
                >
                  <div
                    className={styles.cardImage}
                    style={
                      event.image
                        ? {
                            backgroundImage: `url("${event.image}")`,
                          }
                        : undefined
                    }
                  >
                    {!event.image && (
                      <div className={styles.imagePlaceholder}>
                        <div className={styles.placeholderLogo}>
                          <span>M</span>L
                        </div>

                        <div className={styles.placeholderText}>
                          MILK LOVE
                        </div>
                      </div>
                    )}
                  </div>

                  <div className={styles.cardInfo}>
                    {event.type && <p className={styles.eventType}>{event.type}</p>}

                    {(title || "").trim() && <h3>{title}</h3>}

                    {description && <p>{description}</p>}

                    {event.date && <p className={styles.location}>{event.date.slice(0, 4)}</p>}

                    {event.location && (
                      <p className={styles.location}>
                        {event.location}
                      </p>
                    )}

                    {event.source && (
                      <a
                        className={styles.source}
                        href={event.source}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {isEnglish
                          ? "Original source ↗"
                          : "原始来源 ↗"}
                      </a>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className={styles.empty}>
            <span>♡</span>

            <p>
              {isEnglish
                ? "No memories recorded for this day yet."
                : "这一天暂时还没有收录回忆。"}
            </p>
          </div>
        )}
      </section>

      {/* Footer */}

      <footer className={styles.footer}>
        <div className={styles.footerHearts}>
          <span className={`${styles.footerHeart} ${styles.milk}`}>
            ♥
          </span>

          <span className={`${styles.footerHeart} ${styles.love}`}>
            ♥
          </span>

          <span className={`${styles.footerHeart} ${styles.orangeHeart}`}>
            ♥
          </span>
        </div>

        <p>MILK LOVE ON THIS DAY</p>

        <span>MADE WITH LOVE FOR MILKLOVE</span>
      </footer>
    </main>
  );
}