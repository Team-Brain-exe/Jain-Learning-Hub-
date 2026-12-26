import { forwardRef } from "react";
import FullCalendar from "@fullcalendar/react";
import multiMonthPlugin from "@fullcalendar/multimonth";
import type { DayCellContentArg } from "@fullcalendar/core";
import { isoToDay } from "@/data/learning-paths";

export interface TermCalendarProps {
  /** inclusive ISO date ranges, one per course, in order */
  ranges: { start: string; end: string }[];
  startIso: string;
  todayIso: string;
}

const dayOf = (d: Date) =>
  Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000);

/**
 * FullCalendar's multi-month view, restyled (see home.css) so every day is a tile and the
 * days a course covers take that course's colour plus one of five textures.
 * Colours come from --hc-0…--hc-3 on the wrapper; the toolbar is replaced by the planner's buttons.
 */
const TermCalendar = forwardRef<FullCalendar, TermCalendarProps>(function TermCalendar(
  { ranges, startIso, todayIso },
  ref,
) {
  const spans = ranges.map((r) => [isoToDay(r.start), isoToDay(r.end)] as const);
  const startDay = isoToDay(startIso);
  const endDay = spans.at(-1)?.[1];
  const todayDay = isoToDay(todayIso);

  const classesFor = (arg: DayCellContentArg) => {
    if (arg.isOther) return [];
    const d = dayOf(arg.date);
    const out: string[] = [];
    const i = spans.findIndex(([a, b]) => d >= a && d <= b);
    if (i !== -1) out.push("hc-on", `hc-c${i}`, `tex-${(d * 7 + i * 3 + (d % 3)) % 5}`);
    if (d === startDay) out.push("hc-start");
    if (d === endDay) out.push("hc-end");
    if (d === todayDay) out.push("hc-today");
    return out;
  };

  return (
    <FullCalendar
      ref={ref}
      plugins={[multiMonthPlugin]}
      initialView="multiMonthThree"
      initialDate={startIso}
      views={{ multiMonthThree: { type: "multiMonth", duration: { months: 3 } } }}
      multiMonthMaxColumns={3}
      multiMonthMinWidth={300}
      multiMonthTitleFormat={{ month: "long", year: "numeric" }}
      firstDay={1}
      fixedWeekCount={false}
      showNonCurrentDates={false}
      headerToolbar={false}
      dayHeaderFormat={{ weekday: "narrow" }}
      height="auto"
      dayCellClassNames={classesFor}
      events={[]}
    />
  );
});

export default TermCalendar;
