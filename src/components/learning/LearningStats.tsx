import { BookOpen, CheckCircle2, Clock, Trophy } from "lucide-react";

export interface LearningStatsProps {
  enrolledCount: number;
  lessonsDoneCount: number;
  completedCount: number;
  inProgressCount: number;
}

export function LearningStats({
  enrolledCount,
  lessonsDoneCount,
  completedCount,
  inProgressCount,
}: LearningStatsProps) {
  const statItems = [
    {
      id: "enrolled",
      label: "Enrolled Courses",
      value: enrolledCount,
      icon: BookOpen,
      iconColor: "text-primary",
      bgColor: "bg-[oklch(0.93_0.04_258)]",
      description: "Total courses joined",
    },
    {
      id: "in-progress",
      label: "In Progress",
      value: inProgressCount,
      icon: Clock,
      iconColor: "text-[oklch(0.45_0.12_80)]",
      bgColor: "bg-[oklch(0.95_0.07_95)]",
      description: "Active coursework",
    },
    {
      id: "lessons-done",
      label: "Lessons Completed",
      value: lessonsDoneCount,
      icon: CheckCircle2,
      iconColor: "text-[oklch(0.42_0.13_152)]",
      bgColor: "bg-[oklch(0.93_0.07_152)]",
      description: "Completed modules",
    },
    {
      id: "completed",
      label: "Courses Completed",
      value: completedCount,
      icon: Trophy,
      iconColor: "text-[oklch(0.32_0.05_295)]",
      bgColor: "bg-[oklch(0.91_0.05_295)]",
      description: "Certificates earned",
    },
  ];

  return (
    <section aria-label="Learner Overview Statistics">
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {statItems.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.id}
              className={`flex flex-col justify-between rounded-[22px] p-4 transition hover:-translate-y-0.5 sm:p-5 ${item.bgColor}`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-navy/70">
                  {item.label}
                </span>
                <span
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-white shadow-sm"
                  aria-hidden="true"
                >
                  <Icon className={`h-5 w-5 ${item.iconColor}`} />
                </span>
              </div>

              <div className="mt-6">
                <p className="font-display text-4xl font-bold leading-none text-navy sm:text-5xl">
                  {item.value}
                </p>
                <p className="mt-2 text-xs font-medium text-navy/65">{item.description}</p>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
