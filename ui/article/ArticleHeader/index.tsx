import Title from "../Title";
import ArticleDates from "../ArticleDates";
import { cn } from "@lib/utils";

interface ArticleHeaderProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  published?: string;
}

const ArticleHeader = ({ title, subtitle, published }: ArticleHeaderProps) => (
  <>
    <Title>{title}</Title>
    {subtitle && (
      <p
        className={cn(
          "text-[1.0625rem] leading-7 text-ink-500 font-light justify-self-center self-center text-center max-w-3xl md:text-[1.1875rem]",
          published ? "mb-4" : "mb-12 md:mb-16"
        )}
      >
        {subtitle}
      </p>
    )}
    {published && <ArticleDates published={published} />}
  </>
);

export default ArticleHeader;
