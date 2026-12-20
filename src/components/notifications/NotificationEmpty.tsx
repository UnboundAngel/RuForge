import { BellGlyph } from "./BellGlyph";
import { PanelEmptyState } from "./PanelEmptyState";

type Props = {
  hasChannels: boolean;
  onFollowChannel: () => void;
};

export function NotificationEmpty({ hasChannels, onFollowChannel }: Props) {
  return (
    <PanelEmptyState
      icon={<BellGlyph unread={0} open={false} size={24} />}
      title="Nothing new"
      body="New uploads from channels you follow and your finished downloads land here."
      action={{ label: hasChannels ? "Manage channels" : "Follow a channel", onClick: onFollowChannel }}
    />
  );
}
