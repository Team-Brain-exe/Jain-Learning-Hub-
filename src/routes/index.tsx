import { createFileRoute } from "@tanstack/react-router";
import homeCss from "@/components/home/home.css?url";
import { AnnouncementTicker } from "@/components/home/AnnouncementTicker";
import { HomeHero } from "@/components/home/HomeHero";
import { DepartmentStrip } from "@/components/home/DepartmentStrip";
import { FeaturedCourseSection } from "@/components/home/FeaturedCourseSection";
import { CategoryShowcase } from "@/components/home/CategoryShowcase";
import { StatementArch } from "@/components/home/StatementArch";
import { FeaturedLearningPaths } from "@/components/home/FeaturedLearningPaths";
import { FeatureBento } from "@/components/home/FeatureBento";
import { HomeFaq } from "@/components/home/HomeFaq";
import { CreatorSpotlight } from "@/components/home/CreatorSpotlight";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "JAIN FET Learning Hub — Learn from the people who teach you" },
      {
        name: "description",
        content:
          "Courses by JAIN FET faculty, and by senior students whose courses faculty have reviewed. Browse by subject, follow a learning path and plan your term.",
      },
      { property: "og:title", content: "JAIN FET Learning Hub" },
      {
        property: "og:description",
        content:
          "Learn from the people who teach you: faculty courses and faculty-reviewed student courses.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      { rel: "stylesheet", href: homeCss },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Inter+Tight:wght@500;600;700;800&display=swap",
      },
    ],
  }),
  component: Home,
});

function Home() {
  return (
    <div className="home pb-8">
      <AnnouncementTicker />
      <HomeHero />
      <DepartmentStrip />
      <FeaturedCourseSection />
      <CategoryShowcase />
      <StatementArch />
      <FeaturedLearningPaths />
      <FeatureBento />
      <HomeFaq />
      <CreatorSpotlight />
    </div>
  );
}
