import { useAllCourses } from "@/data/platform";
import { capitalise, countWord, departmentOf, isStudentCourse } from "./course-art";
import { Reveal } from "./motion";

const card =
  "relative flex flex-col justify-end overflow-hidden rounded-[24px] p-[26px] min-h-[200px] transition-[translate,box-shadow] duration-300 hover:-translate-y-1 hover:shadow-[0_18px_40px_oklch(0.3_0.05_258/0.14)]";
const title = "font-display relative text-2xl font-bold leading-[1.1] tracking-[-0.02em]";
const body = "relative mt-2 max-w-[34ch] text-[15px] leading-normal";

/** Six things the hub really does, as a bento grid. Shapes are decorative and drift gently. */
export function FeatureBento() {
  const all = useAllCourses();
  const faculty = all.filter((c) => !isStudentCourse(c)).length;
  const depts = [...new Set(all.map(departmentOf).filter(Boolean))].length;

  return (
    <section aria-labelledby="home-bento-title" className="mx-auto max-w-[1240px] px-6 pb-10 pt-28">
      <h2
        id="home-bento-title"
        className="font-display mb-8 text-center text-[clamp(34px,4.4vw,56px)] font-bold leading-[1.02]"
      >
        What the hub does for you
      </h2>
      <ul className="grid gap-4 sm:grid-cols-2 lg:auto-rows-[220px] lg:grid-cols-4">
        <Reveal
          as="li"
          delay={0}
          className={`${card} bg-primary text-primary-foreground sm:col-span-2 lg:col-span-1 lg:row-span-2`}
        >
          <span aria-hidden className="absolute inset-x-[26px] top-[26px] grid grid-cols-4 gap-2">
            <span
              className="home-morph aspect-square rounded-full bg-(--h-yel)"
              style={{ animationDelay: "0.0s" }}
            />
            <span
              className="home-morph aspect-square rounded-[50%_50%_0_50%] bg-(--h-coral)"
              style={{ animationDelay: "-1.3s" }}
            />
            <span
              className="home-morph aspect-square rounded-[14px] bg-(--h-grn)"
              style={{ animationDelay: "-2.6s" }}
            />
            <span
              className="home-morph aspect-square rounded-[50%_0_50%_50%] bg-(--h-lav)"
              style={{ animationDelay: "-3.9s" }}
            />
            <span
              className="home-morph aspect-square rounded-[0_50%_50%_50%] bg-(--h-teal)"
              style={{ animationDelay: "-5.2s" }}
            />
            <span
              className="home-spin aspect-square rounded-full border-[10px] border-white/85"
              style={{ animationDelay: "-6.5s" }}
            />
            <span
              className="home-morph aspect-square rounded-[50%_50%_50%_0] bg-(--h-yel)"
              style={{ animationDelay: "-7.8s" }}
            />
            <span
              className="home-morph aspect-square rounded-[14px] bg-(--h-coral)"
              style={{ animationDelay: "-9.1s" }}
            />
          </span>
          <h3 className={`${title} mt-40 max-w-[12ch] text-[38px] lg:mt-0`}>
            Your professors teach it.
          </h3>
          <p className={`${body} opacity-95`}>
            {capitalise(countWord(faculty))} of the {countWord(all.length)} courses are taught by
            faculty from {countWord(depts)} {depts === 1 ? "department" : "departments"}. Real names
            and roles on every course.
          </p>
        </Reveal>
        <Reveal as="li" delay={80} className={`${card} bg-(--h-yel)`}>
          <span
            aria-hidden
            className="home-spin pat-python absolute -right-7 -top-7 h-[130px] w-[130px] rounded-[30px]"
          />
          <h3 className={title}>Seniors write the rest</h3>
          <p className={body}>A faculty member reviews every one first.</p>
        </Reveal>
        <Reveal as="li" delay={160} className={`${card} bg-(--h-coral-l)`}>
          <span
            aria-hidden
            className="home-bob absolute -right-6 -top-6 h-[120px] w-[120px] rounded-full border-[18px] border-(--h-coral)"
          />
          <span
            aria-hidden
            className="home-bob absolute right-[92px] top-[26px] h-[34px] w-[34px] rounded-full bg-primary [animation-delay:-3s]"
          />
          <h3 className={title}>Your own pace</h3>
          <p className={`${body} text-[oklch(0.32_0.05_35)]`}>
            Short lessons; pick up where you left off.
          </p>
        </Reveal>
        <Reveal as="li" delay={240} className={`${card} bg-(--h-teal-l)`}>
          <span
            aria-hidden
            className="home-bob absolute -right-5 -top-5 h-[110px] w-[110px] rounded-full bg-(--h-teal)"
          />
          <span
            aria-hidden
            className="home-morph absolute right-[70px] top-[50px] h-12 w-12 rounded-xl bg-(--h-grn)"
          />
          <h3 className={title}>Quizzes in every course</h3>
          <p className={body}>Practice questions and a final quiz.</p>
        </Reveal>
        <Reveal as="li" delay={320} className={`${card} bg-navy text-navy-foreground`}>
          <span
            aria-hidden
            className="home-morph absolute right-[22px] top-[22px] h-[90px] w-[90px] rounded-[50%_50%_50%_0] bg-(--h-yel)"
          />
          <h3 className={title}>Verifiable certificates</h3>
          <p className={`${body} opacity-85`}>Anyone can check yours on the verify page.</p>
        </Reveal>
        <Reveal as="li" delay={400} className={`${card} bg-(--h-lav-l) sm:col-span-2`}>
          <span
            aria-hidden
            className="absolute right-[26px] top-[26px] grid grid-cols-[repeat(7,22px)] gap-[5px] max-sm:hidden"
          >
            {[
              "grn",
              "grn",
              "grn",
              "yel",
              "yel",
              "yel",
              "yel",
              "yel",
              "yel",
              "coral",
              "coral",
              "coral",
              "coral",
            ].map((c, i) => (
              <span
                key={i}
                className="home-bob h-[22px] rounded-md"
                style={{ background: `var(--h-${c})`, animationDelay: `${i * 0.18}s` }}
              />
            ))}
            <span className="home-bob h-[22px] rounded-md bg-navy [animation-delay:2.5s]" />
          </span>
          <h3 className={`${title} text-[30px]`}>Paths and a term planner</h3>
          <p className={`${body} text-[oklch(0.32_0.05_295)]`}>
            Suggested orders for the courses already here, laid out on your own calendar.
          </p>
        </Reveal>
      </ul>
    </section>
  );
}
