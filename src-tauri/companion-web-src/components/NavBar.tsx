import { ChevronLeft } from "./icons";
import "./navbar.css";

type Props = {
  title: string;
  /** True once the page's big title is under the bar: the bar fills in and shows the small title. */
  solid: boolean;
  onBack: () => void;
  /** Album and artist pages: the bar floats over the art until it fills with the page tint. */
  overArt?: boolean;
};

/** iOS navigation bar for every pushed page: a round back button and a centered small title. */
export function NavBar({ title, solid, onBack, overArt = false }: Props) {
  return (
    <div className={`ph-nav${overArt ? " ph-nav--art" : ""}${solid ? " ph-nav--solid" : ""}`}>
      <button type="button" className="ph-back" onClick={onBack} aria-label="Back">
        <ChevronLeft size={24} strokeWidth={2.5} />
      </button>
      <span className="ph-nav-title" aria-hidden={!solid}>{title}</span>
    </div>
  );
}
