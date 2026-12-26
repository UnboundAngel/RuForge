import type { ScheduledFeatureModule } from "@/lib/scheduled/registry";
import { RecapEntryCard } from "./RecapEntryCard";
import { RecapHost } from "./RecapHost";

const feature: ScheduledFeatureModule = {
  slots: {
    "app.host": RecapHost,
    "myruforge.card": RecapEntryCard,
  },
};

export default feature;
