import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { useAllCourses } from "@/data/platform";
import { capitalise, countWord, isStudentCourse } from "./course-art";

/** Answers drawn from how the platform actually works; counts come from the course data. */
export function HomeFaq() {
  const all = useAllCourses();
  const faculty = all.filter((c) => !isStudentCourse(c)).length;
  const students = all.length - faculty;
  const faqs = [
    {
      q: "Who teaches the courses?",
      a: `${capitalise(countWord(faculty))} of the ${countWord(all.length)} courses are taught by faculty members of the Faculty of Engineering and Technology.${
        students
          ? ` Senior students wrote the other ${countWord(students)}, and faculty reviewed them before they were published.`
          : ""
      }`,
    },
    {
      q: "How are student-made courses checked?",
      a: "Each submission goes through AI-assisted checks that flag possible accuracy or originality issues. A faculty member then reviews it and makes the final decision.",
    },
    {
      q: "Are the learning paths official programmes?",
      a: "No. They are suggested orders for courses already on the hub. Your department’s curriculum comes first.",
    },
    {
      q: "Is the term planner a timetable?",
      a: "No. It lays each course’s length in weeks onto dates you choose, so you can see how a term might look. Nothing is booked.",
    },
    {
      q: "Can I create a course?",
      a: "Yes. Build it in Creator Studio and submit it for review. Start from “Become a course creator”.",
    },
  ];

  return (
    <section aria-labelledby="home-faq-title" className="mx-auto max-w-[860px] px-6 pb-16 pt-28">
      <h2
        id="home-faq-title"
        className="font-display text-center text-[clamp(34px,4.4vw,56px)] font-bold leading-[1.02]"
      >
        Questions, answered
      </h2>
      <Accordion
        type="single"
        collapsible
        defaultValue="faq-0"
        className="mt-9 flex flex-col gap-2.5"
      >
        {faqs.map((f, i) => (
          <AccordionItem
            key={f.q}
            value={`faq-${i}`}
            className="rounded-2xl border border-border bg-card px-[22px] data-[state=open]:border-primary/30 data-[state=open]:bg-(--h-blue-xl)"
          >
            <AccordionTrigger className="py-5 text-base font-semibold hover:no-underline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary">
              {f.q}
            </AccordionTrigger>
            <AccordionContent className="pb-5 text-[15px] leading-relaxed text-muted-foreground">
              {f.a}
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </section>
  );
}
