import { AnimatedHeroSection } from "@/components/home/AnimatedHeroSection";
import { BrandHighlights } from "@/components/home/BrandHighlights";
import { CategoryGrid } from "@/components/home/CategoryGrid";
import { TrendingSection } from "@/components/home/TrendingSection";
import { EditorialBanner } from "@/components/home/EditorialBanner";
import { NewArrivalsSection } from "@/components/home/NewArrivalsSection";
import { OccasionSection } from "@/components/home/OccasionSection";
import { InstagramGallery } from "@/components/home/InstagramGallery";
import { ResellerSection } from "@/components/home/ResellerSection";
import { BrandStory } from "@/components/home/BrandStory";
import { Newsletter } from "@/components/home/Newsletter";

export default function HomePage() {
  return (
    <>
      <AnimatedHeroSection />
      <BrandHighlights />
      <CategoryGrid />
      <TrendingSection />
      <EditorialBanner />
      <NewArrivalsSection />
      <OccasionSection />
      <InstagramGallery />
      <ResellerSection />
      <BrandStory />
      <Newsletter />
    </>
  );
}
