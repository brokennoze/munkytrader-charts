import type { Meta, StoryObj } from '@storybook/react-vite';
import { FavoritePill } from './FavoritePill';
import { Kbd, ShortcutRow } from './Kbd';
import { Sparkline } from './Sparkline';
import { StatusBadge, StatusDot } from './StatusBadge';

const meta: Meta = {
  title: 'UI/Status & Misc',
  tags: ['autodocs'],
};

export default meta;
type Story = StoryObj;

export const BadgesAndShortcuts: Story = {
  render: () => (
    <div className="flex max-w-sm flex-col gap-5 rounded-lg border border-[#2a2e39] bg-[#1e222d] p-4">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge color="#26a69a" borderColor="#26a69a">
          <StatusDot color="#26a69a" />
          Live
        </StatusBadge>
        <StatusBadge color="#ff9800" borderColor="#ff9800">
          <StatusDot color="#ff9800" />
          Reconnecting
        </StatusBadge>
        <StatusBadge color="#ef5350" borderColor="#ef5350">
          <StatusDot color="#ef5350" />
          Offline
        </StatusBadge>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <FavoritePill
          name="Crypto"
          active
          color="#f59e0b"
          emoji="🪙"
          onClick={() => {}}
          onColorChange={() => {}}
          onEmojiChange={() => {}}
          onRemoveFavorite={() => {}}
        />
        <FavoritePill
          name="Swing"
          active={false}
          color="#2962ff"
          onClick={() => {}}
          onColorChange={() => {}}
          onEmojiChange={() => {}}
          onRemoveFavorite={() => {}}
        />
      </div>

      <div className="flex items-center gap-4">
        <Sparkline width={80} height={24} points="0,20 14,16 28,18 42,10 56,12 70,5 80,2" color="#26a69a" />
        <Sparkline width={80} height={24} points="0,4 14,7 28,10 42,8 56,14 70,17 80,21" color="#ef5350" />
      </div>

      <div className="flex flex-col border-t border-[#2a2e39] pt-2">
        <ShortcutRow label="Keyboard shortcuts" shortcut="?" />
        <div className="flex items-center gap-1 pt-2 text-xs text-[#787b86]">
          Press <Kbd>Esc</Kbd> to close dialogs
        </div>
      </div>
    </div>
  ),
};
